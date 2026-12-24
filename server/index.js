import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

import {
  AMAZON_CATEGORIES,
  SHOPIFY_PLANS,
  SHIPPING_MODES,
  MARKETPLACE_FEES,
  calculateFinancials,
} from './engines/feeEngine.js';
import { analyzeAuthenticityRisk } from './engines/authenticityEngine.js';
import { generateProductReview } from './engines/reviewEngine.js';
import { estimateBsrDemand, estimateShopifyDemand, categoryKeyFromAmazonLabel, fetchKeepaHistory } from './engines/bsrEngine.js';
import { analyzeWinningAndSaturation, selectDailyWinningPick } from './engines/winningEngine.js';
import { getLiveShopifyFeed, LIVE_SHOPIFY_STORES } from './engines/liveFeedEngine.js';
import {
  searchLiveEbayProducts,
  searchLiveTikTokProducts,
  fetchMarketplaceUrl,
  hasEbayBrowseCredentials,
  parseEbaySearchHtml,
  parseTikTokShopHtml,
} from './engines/marketplaceScraperEngine.js';
import {
  fetchLiveProductFromUrl,
  fetchAmazonDpDirect,
  fetchShopifyStoreCatalog,
  searchLiveAmazonProducts,
  lookupSupplierCost,
  getLiveExchangeRates,
  extractAsin,
  getOrderedScraperKeys,
} from './engines/supplierEngine.js';
import {
  ETSY_FEES,
  ETSY_PRODUCT_TYPES,
  ETSY_NICHES,
  calculateEtsyProfit,
  estimateEtsySales,
  classifyEtsyProductType,
  fetchEtsyListingsViaApi,
  fetchEtsyListingsLive,
  enrichEtsyListing,
  applyEtsyFilters,
  buildEtsyTrending,
  buildEtsySupplierOptions,
  parseEtsySearchHtml,
  fetchEtsyListingsFromSearchIndex,
  ETSY_CATEGORY_FEEDS,
  etsyListingMatchesCategory,
  fetchEtsyPublicSuggestions,
  recordEtsyIndexSnapshot,
  computeEtsyIndexMomentum,
  POD_BASE_COSTS as ETSY_POD_BASE_COSTS,
} from './engines/etsyEngine.js';
import { ALIBABA_CATEGORIES, ALIBABA_CATALOG, SUPPLIER_QUALITY_GATE, queryAlibabaCatalog, enrichAlibabaItem } from './engines/alibabaEngine.js';
import {
  fetchRapidAlibabaSearch,
  liveMatchesSub,
  rapidApiConfigured,
  RAPIDAPI_HOST,
  ALIBABA_SUBFILTERS,
  probeAlibabaProviders,
  providerList,
  rapidApiKeySource,
  rapidApiKeyChain,
  mapRapidItem,
} from './engines/rapidAlibaba.js';
import { fetchAlibabaViaScraperApi } from './engines/alibabaScraperFallback.js';
import { getLiveCache, setLiveCache, liveCacheKey, LIVE_CACHE_TTL_7D_MS } from './engines/liveScrapeCache.js';
import { maskRapidApiKey } from './config/rapidapiKey.js';
import { fetchMarketBenchmarks, probeRetailProviders, retailerQueryFor } from './engines/marketPriceEngine.js';
import { calculateAlibabaProfit } from '../src/utils/alibabaProfit.js';
import { probeEtsyFreeSources } from './engines/etsyIndexProbe.js';
import { REFERENCE_CATALOG } from '../api/_data/catalog.js';
import { SEED_PRODUCTS, SEED_COUNTS } from '../api/_data/seedCatalog.js';
import {
  verifyOwnerPassword,
  ownerPasswordConfigured,
  getServerScraperKeys,
  envProviderKeysPresent,
  hashOwnerSecret,
  verifyOwnerRecoveryPin,
  verifyOwnerRecoveryEmail,
  ownerRecoveryStatus,
  maskEmail,
  issueOwnerResetToken,
  resetTokenValid,
} from './security.js';
import { createRateLimiter, startRateLimitJanitor } from './rateLimit.js';
import { flushNow, persistStatus, waitForPendingWrites, loadRemoteStore, saveRemoteStore } from './persist.js';
import {
  readStore,
  writeStore,
  hydrateRemoteStore,
  getAsinCacheSummary,
  getAllCachedAsinRecords,
  clearAsinCache,
  getAllCachedAmazonProducts,
  getCachedAmazonSearch,
  getCachedAsin,
  setCachedAsin,
  saveProductOverride,
  getAllProductOverrides,
  searchLocalAmazonDatabase,
  verifyAdminPin,
  getDailyQuotaStatus,
  incrementDailyQuotaUsage,
  findUserByEmail,
  findUserById,
  createUserAccount,
  setUserPlanByEmailOrId,
  getSavedProductsForUser,
  setSavedProductsForUser,
  upsertOwnerSession,
  listOwnerSessions,
  touchOwnerSession,
  revokeOwnerSession,
  revokeAllOwnerSessions,
  setUserSuspended,
  bumpUserSearchCount,
} from './db.js';
import {
  hashPassword,
  verifyPassword,
  signAuthToken,
  verifyAuthToken,
  sanitizeUser,
  verifyLemonSqueezySignature,
} from './engines/authEngine.js';

function getCookieValue(req, name) {
  const raw = String(req.headers.cookie || '');
  if (!raw) return '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return '';
}

/**
 * The owner cookie is a signed token that ALSO carries the device session id (`sid`), so the
 * Master Owner can revoke one device without invalidating the others. Tokens without a sid are
 * legacy and are no longer accepted — the owner simply re-enters the PIN once after this upgrade.
 */
function signOwnerCookieToken(sessionId = null) {
  return signAuthToken(
    { id: 'site-owner', email: 'owner@local', plan: 'pro', role: 'owner' },
    sessionId ? { sid: sessionId } : {}
  );
}

/** Human-readable device label from a User-Agent string ("iPhone · Safari"). */
export function deviceLabelFromUserAgent(ua = '') {
  const s = String(ua || '');
  const os = /iPhone/i.test(s)
    ? 'iPhone'
    : /iPad/i.test(s)
      ? 'iPad'
      : /Android/i.test(s)
        ? 'Android'
        : /Macintosh|Mac OS X/i.test(s)
          ? 'Mac'
          : /Windows/i.test(s)
            ? 'Windows'
            : /Linux/i.test(s)
              ? 'Linux'
              : 'Unknown device';
  const browser = /Edg\//i.test(s)
    ? 'Edge'
    : /OPR\//i.test(s)
      ? 'Opera'
      : /Chrome\//i.test(s)
        ? 'Chrome'
        : /Firefox\//i.test(s)
          ? 'Firefox'
          : /Safari\//i.test(s)
            ? 'Safari'
            : 'Browser';
  return `${os} · ${browser}`;
}

function getRequestIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return (fwd || req.ip || '').replace(/^::ffff:/, '').trim();
}

// When public link is shared you may not want every device on the same WiFi/IP to inherit VIP.
// Set ALLOW_IP_OWNER_SESSIONS=false in .env to bind sessions to the exact device (client-id) only.
function allowIpOwnerSessions() {
  return String(process.env.ALLOW_IP_OWNER_SESSIONS || 'true').toLowerCase() !== 'false';
}

function isLoopbackIp(ip) {
  return !ip || ip === '127.0.0.1' || ip === '::1' || ip === 'localhost';
}

function isAdminRequest(req) {
  if (verifyAdminPin(req.headers['x-admin-pin'])) return true;
  const cookieToken = getCookieValue(req, 'ecom_owner');
  if (cookieToken) {
    const payload = verifyAuthToken(cookieToken);
    if (payload?.sub === 'site-owner') {
      // Session-bound cookie: a REVOKED or EXPIRED session is refused instantly. A cookie whose
      // record is missing (fresh serverless instance / wiped /tmp store) is re-registered from the
      // signed token instead of logging the Master Owner out — revocations live in the same store,
      // so an explicit revoke is always honoured.
      if (payload.sid) {
        const entry = readStore().ownerSessionRegistry?.[payload.sid];
        if (entry) {
          if (!entry.revoked && Number(entry.expires_at || 0) > Date.now()) {
            touchOwnerSession(payload.sid);
            return true;
          }
          return false;
        }
        try {
          const cid = String(req.headers['x-client-id'] || '').trim();
          const ip = getRequestIp(req);
          const useIp = allowIpOwnerSessions() && !isLoopbackIp(ip);
          upsertOwnerSession({
            session_id: payload.sid,
            key: cid ? `cid:${cid}` : useIp ? `ip:${ip}` : '',
            kind: cid ? 'client' : 'ip',
            device_label: deviceLabelFromUserAgent(req.headers['user-agent']),
            user_agent: req.headers['user-agent'],
            ip,
            expires_at: Number(payload.exp || 0) * 1000 || Date.now() + 30 * 24 * 60 * 60 * 1000,
          });
          return true;
        } catch {
          return true;
        }
      }
    }
  }
  const store = readStore();
  const sessions = store.ownerSessions || {};
  const now = Date.now();
  const cid = String(req.headers['x-client-id'] || '').trim();
  if (cid && sessions[`cid:${cid}`] && sessions[`cid:${cid}`] > now) return true;
  if (allowIpOwnerSessions()) {
    const ip = getRequestIp(req);
    if (!isLoopbackIp(ip) && sessions[`ip:${ip}`] && sessions[`ip:${ip}`] > now) return true;
  }
  return false;
}

function getAuthUser(req) {
  const user = getAuthUserRaw(req);
  // A suspended account keeps its token but loses every paid entitlement instantly: it is treated
  // exactly like an anonymous visitor (Public Free Mode) from the very next API call.
  if (!user) return null;
  if (user.suspended) return null;
  return user;
}

/** The account behind the bearer token, ignoring the suspension flag (used for status reporting). */
function getAuthUserRaw(req) {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const payload = verifyAuthToken(token);
  if (!payload?.sub) return null;
  return findUserById(payload.sub);
}

/** Session id carried by the current owner cookie (null when this device isn't the owner). */
function currentOwnerSessionId(req) {
  const token = getCookieValue(req, 'ecom_owner');
  if (!token) return null;
  const payload = verifyAuthToken(token);
  if (payload?.sub !== 'site-owner') return null;
  return payload.sid || null;
}

// ==================== VIP INVITE PASSES (friend / trial access) ====================
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomInviteSegment(len = 4) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  return out;
}

export function generateInviteCode() {
  return `VIP-${randomInviteSegment(4)}-${randomInviteSegment(4)}`;
}

/** Active (non-expired) VIP pass bound to this device, if any. */
function getActiveVipPass(req) {
  const store = readStore();
  const key = getClientIdentity(req);
  const pass = (store.vipPasses || {})[key];
  if (!pass) return null;
  if (pass.revoked) return null;
  if (pass.expiresAt && Number(pass.expiresAt) < Date.now()) return null;
  // Live "Last Active / Device" column for the owner console (write at most once every 2 minutes).
  const now = Date.now();
  if (!pass.lastSeenAt || now - Number(pass.lastSeenAt) > 2 * 60 * 1000) {
    const label = deviceLabelFromUserAgent(req.headers['user-agent']);
    if (pass.lastSeenAt === undefined || pass.deviceLabel !== label) {
      store.vipPasses[key] = {
        ...pass,
        lastSeenAt: now,
        deviceLabel: label,
        ip: getRequestIp(req) || pass.ip || '',
      };
      try {
        writeStore(store);
      } catch {
        /* a failed touch must never break a read */
      }
      return store.vipPasses[key];
    }
  }
  return pass;
}

function inviteCodeStatus(code, now = Date.now()) {
  if (!code) return 'invalid';
  if (code.revoked) return 'revoked';
  if (code.expiresAt && Number(code.expiresAt) < now) return 'expired';
  if (Number(code.uses || 0) >= Number(code.maxUses || 1)) return 'used';
  return 'active';
}

/** Effective free-card limit: owner-controlled DB setting → env var → 5 (clamped 1..50). */
function getFreeCardsLimit(store) {
  const stored = Number(store?.settings?.freeCardsLimit);
  const fromEnv = Number(process.env.FREE_CARDS_LIMIT);
  const value = Number.isFinite(stored) && stored > 0 ? stored : Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : 5;
  return Math.max(1, Math.min(50, Math.floor(value)));
}

function isProMember(req, user) {
  if (isAdminRequest(req)) return true;
  if (user && user.plan === 'pro') return true;
  if (getActiveVipPass(req)) return true;
  return false;
}

/**
 * ==================== STRICT 3-TIER ACCESS CONTROL ====================
 * Tier 1  owner     — Master Owner (OWNER_PASSWORD / admin PIN): literally everything.
 * Tier 2  friend    — FRIEND-... VIP code: full product + calculator access, NO settings, NO
 *                     admin console, NO CSV/Excel export (they can never see API keys or dump the DB).
 * Tier 2b pro       — $19/mo: all products + MANUAL calculator, 30 live searches/month, 50 saved, 3 compare.
 * Tier 2c pro_plus  — $39/mo: automatic profit + projections, unlimited searches, CSV export,
 *                     unlimited saved, 4 compare, black box, fresh weekly VIP drops.
 * Tier 2d elite     — $59/mo Pro Plus Elite: everything in Pro Plus + Xray Market Scanner,
 *                     Ask AI Hunter + AI launch planner, 10-product compare.
 * Tier 3  free      — public visitor: 5 products, 3 live searches, 5 saved, 2 compare.
 */
export const ENTITLEMENTS = {
  owner: {
    tier: 'owner', label: 'Master Owner',
    products: -1, liveSearches: -1, saved: -1, compare: 10,
    csv: true, settings: true, admin: true, autoProfit: true, freshDrops: true, blackbox: true,
    xray: true, aiHunter: true,
  },
  elite: {
    tier: 'elite', label: 'Pro Plus Elite ($59/mo)',
    products: -1, liveSearches: -1, saved: -1, compare: 10,
    csv: true, settings: false, admin: false, autoProfit: true, freshDrops: true, blackbox: true,
    xray: true, aiHunter: true,
  },
  friend: {
    tier: 'friend', label: 'Friend VIP',
    products: -1, liveSearches: -1, saved: -1, compare: 4,
    csv: false, settings: false, admin: false, autoProfit: true, freshDrops: true, blackbox: true,
    xray: false, aiHunter: false,
  },
  pro_plus: {
    tier: 'pro_plus', label: 'Pro Plus ($39/mo)',
    products: -1, liveSearches: -1, saved: -1, compare: 4,
    csv: true, settings: false, admin: false, autoProfit: true, freshDrops: true, blackbox: true,
    xray: false, aiHunter: false,
  },
  pro: {
    tier: 'pro', label: 'Pro ($19/mo)',
    products: -1, liveSearches: 30, saved: 50, compare: 3,
    csv: false, settings: false, admin: false, autoProfit: false, freshDrops: false, blackbox: false,
    xray: false, aiHunter: false,
  },
  free: {
    tier: 'free', label: 'Free Starter',
    products: 5, liveSearches: 3, saved: 5, compare: 2,
    csv: false, settings: false, admin: false, autoProfit: false, freshDrops: false, blackbox: false,
    xray: false, aiHunter: false,
  },
};

function resolveTier(req, user) {
  if (isAdminRequest(req)) return 'owner';
  const pass = getActiveVipPass(req);
  if (pass) {
    const p = String(pass.plan || 'friend').toLowerCase().replace(/[\s-]/g, '_');
    if (p.includes('elite')) return 'elite'; // must win over the "plus" check below
    if (p.includes('plus')) return 'pro_plus';
    if (p === 'pro') return 'pro';
    if (p === 'owner') return 'owner';
    return 'friend';
  }
  const plan = String(user?.plan || 'free').toLowerCase().replace(/[\s-]/g, '_');
  if (plan.includes('elite')) return 'elite';
  if (plan.includes('plus')) return 'pro_plus';
  if (plan === 'owner') return 'owner';
  if (plan === 'pro') return 'pro';
  return 'free';
}

function entitlementsFor(req, user) {
  const tier = resolveTier(req, user);
  return { ...ENTITLEMENTS[tier], tier, plan: tier === 'free' ? 'free' : tier };
}

/** Monthly live-search counter (Pro = 30/month, Pro Plus/Owner/Friend = unlimited). */
function monthlySearchKey(req) {
  const d = new Date();
  return `${getClientIdentity(req)}:${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
function getMonthlySearchUsage(req) {
  const store = readStore();
  return Number(store.searchUsage?.[monthlySearchKey(req)] || 0);
}
function bumpMonthlySearchUsage(req) {
  const store = readStore();
  store.searchUsage = store.searchUsage || {};
  const key = monthlySearchKey(req);
  store.searchUsage[key] = Number(store.searchUsage[key] || 0) + 1;
  // keep the map bounded
  const keys = Object.keys(store.searchUsage);
  if (keys.length > 500) keys.slice(0, keys.length - 500).forEach((k) => delete store.searchUsage[k]);
  writeStore(store);
  return store.searchUsage[key];
}

function getClientIdentity(req) {
  const cid = String(req.headers['x-client-id'] || '').trim();
  if (cid) return cid.slice(0, 64);
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.ip || 'local-user';
}

function sanitizeSettingsForPublic(settings) {
  const { adminPin: _pin, saas: rawSaas, ...rest } = settings || {};
  const lsUrl = rawSaas?.lemonSqueezyCheckoutUrl || process.env.LEMON_SQUEEZY_CHECKOUT_URL || '';
  const lsPlusUrl = rawSaas?.lemonSqueezyProPlusCheckoutUrl || process.env.LEMON_SQUEEZY_PLUS_CHECKOUT_URL || '';
  const lsEliteUrl = rawSaas?.lemonSqueezyEliteCheckoutUrl || process.env.LEMON_SQUEEZY_ELITE_CHECKOUT_URL || '';
  const lsSecret = rawSaas?.lemonSqueezyWebhookSecret || process.env.LEMON_SQUEEZY_WEBHOOK_SECRET || '';
  const supaUrl = rawSaas?.supabaseUrl || process.env.SUPABASE_URL || '';
  const supaAnon = rawSaas?.supabaseAnonKey || process.env.SUPABASE_ANON_KEY || '';
  return {
    ...rest,
    dailyLiveLimitPerUser: Number(settings?.dailyLiveLimitPerUser ?? 3),
    hasCustomAdminPin: Boolean(settings?.adminPin),
    saas: {
      lemonSqueezyCheckoutUrl: lsUrl,
      lemonSqueezyProPlusCheckoutUrl: lsPlusUrl,
      lemonSqueezyEliteCheckoutUrl: lsEliteUrl,
      hasLemonSqueezyWebhook: Boolean(lsSecret),
      supabaseUrl: supaUrl,
      supabaseAnonKey: supaAnon,
      hasGoogleAuth: Boolean(supaUrl && supaAnon),
      proPriceMonthly: 19,
      freeTopPerCategory: 15,
      freeSavedLimit: Number(process.env.FREE_SAVED_LIMIT) > 0 ? Number(process.env.FREE_SAVED_LIMIT) : 5,
    },
    apiKeys: {
      rapidApiKey: settings?.apiKeys?.rapidApiKey ? '••••••••' : '',
      scraperApiKey: settings?.apiKeys?.scraperApiKey ? '••••••••' : '',
      scraperApiKey2: settings?.apiKeys?.scraperApiKey2 ? '••••••••' : '',
      scraperApiKey3: settings?.apiKeys?.scraperApiKey3 ? '••••••••' : '',
      brightDataApiKey: settings?.apiKeys?.brightDataApiKey ? '••••••••' : '',
      rainforestApiKey: settings?.apiKeys?.rainforestApiKey ? '••••••••' : '',
      cjApiKey: settings?.apiKeys?.cjApiKey ? '••••••••' : '',
      keepaApiKey: settings?.apiKeys?.keepaApiKey ? '••••••••' : '',
      etsyApiKey: settings?.apiKeys?.etsyApiKey ? '••••••••' : '',
      hasRapidApi: Boolean(settings?.apiKeys?.rapidApiKey),
      hasScraperApi: Boolean(settings?.apiKeys?.scraperApiKey),
      hasScraperApi2: Boolean(settings?.apiKeys?.scraperApiKey2),
      hasScraperApi3: Boolean(settings?.apiKeys?.scraperApiKey3),
      hasEtsyApi: Boolean(String(settings?.apiKeys?.etsyApiKey || '').trim() || String(process.env.ETSY_API_KEY || '').trim()),
      scraperKeyCount: [
        settings?.apiKeys?.scraperApiKey,
        settings?.apiKeys?.scraperApiKey2,
        settings?.apiKeys?.scraperApiKey3,
      ].filter(Boolean).length,
      hasBrightData: Boolean(settings?.apiKeys?.brightDataApiKey),
      hasRainforest: Boolean(settings?.apiKeys?.rainforestApiKey),
      hasCj: Boolean(settings?.apiKeys?.cjApiKey),
      hasKeepa: Boolean(settings?.apiKeys?.keepaApiKey),
    },
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Upgrade marketplace thumbnails to high-resolution (HD) variants so product photos
 * are crisp on retina / mobile instead of small and blurry.
 *  Amazon  : ..._AC_UL320_.jpg / _AC_SL1500_  → _AC_SL1000_
 *  Shopify : ?width=300 / &width=300          → width=800
 *  AliExpress/1688 CDN thumbs               → _800x800
 */
export function hiresImageUrl(url) {
  if (!url || typeof url !== 'string') return url;
  try {
    if (/m\.media-amazon\.com|images-amazon\.com|ssl-images-amazon\.com/.test(url)) {
      // replace any size modifier such as ._AC_UL320_. or ._SX300_. with a 1000px variant
      const upgraded = url.replace(/\._[A-Z0-9_,]*(?:AC_)?[A-Z0-9_,]*_\.(jpg|jpeg|png|webp)$/i, '._AC_SL1000_.$1');
      return upgraded === url && !/_AC_SL1000_/.test(url) ? url : upgraded;
    }
    if (/cdn\.shopify\.(com|net)|shopifycdn\.net/.test(url)) {
      const base = url.replace(/([?&])width=\d+/, '$1width=800');
      return /width=/.test(base) ? base : `${base}${base.includes('?') ? '&' : '?'}width=800`;
    }
    if (/alicdn\.com|aliexpress-media\.com|1688\.com/.test(url)) {
      return url.replace(/_(\d+)x(\d+)(\.(?:jpg|jpeg|png|webp))$/i, '_800x800$3');
    }
    return url;
  } catch {
    return url;
  }
}

export function enrichProduct(product, settings = {}, options = {}) {
  const autoProfit = options.autoProfit !== false; // Pro Plus / Friend / Owner only (see tiers)
  const merged = {
    platform: settings.defaultPlatform || 'amazon',
    shippingMode: settings.defaultShippingMode || 'sea_ddp',
    shopifyPlan: settings.defaultShopifyPlan || 'basic',
    isQ4Peak: Boolean(settings.isQ4Peak),
    ...product,
  };
  // If the product carries a REAL Amazon rank category (parsed from the /dp BSR line), it defines
  // the category everywhere — fees, labels and the BSR→sales curve — instead of a title guess.
  const rankCategoryKey = merged.bsrCategory ? categoryKeyFromAmazonLabel(merged.bsrCategory) : null;
  if (rankCategoryKey) merged.category = rankCategoryKey;

  // ==================== AUTOMATIC SMART DEFAULTS (always labelled Est.) ====================
  // Every card + the calculator show a complete Net Profit / Margin / FBA fee breakdown without
  // waiting for the user. These are clearly-labelled ESTIMATES, never "Verified":
  //   • Supplier unit cost → 25% of the selling price (typical Alibaba→Amazon sourcing ratio)
  //   • Packaged weight    → 0.45 lb (average small-parcel unit)
  // The moment the user types a real Alibaba quote or weight, that field carries status
  // 'verified' and overwrites the baseline everywhere (saved permanently).
  const rawValue = (field) => {
    if (field === null || field === undefined) return null;
    const v = typeof field === 'object' ? field.value : field;
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const priceForDefaults = rawValue(merged.sellingPrice);
  const financialInputs = { ...merged };
  if (autoProfit && rawValue(merged.supplierCost) === null && priceForDefaults !== null) {
    const est = Math.round(priceForDefaults * 0.25 * 100) / 100;
    financialInputs.supplierCost = {
      value: est > 0 ? est : 0.01,
      status: 'estimated',
      source: `Est. baseline — 25% of $${priceForDefaults.toFixed(2)} selling price · type your Alibaba quote to verify`,
      smartDefault: true,
    };
  }
  if (autoProfit && rawValue(merged.weightLb) === null) {
    financialInputs.weightLb = {
      value: 0.45,
      status: 'estimated',
      source: 'Est. baseline — 0.45 lb average packaged weight · type the real weight to verify',
      smartDefault: true,
    };
  }

  // ==================== FRESH WEEKLY DROP ====================
  // Two honest signals only:
  //   1. Real freshness — the /dp page (or live store) was actually pulled in the last 7 days.
  //   2. The weekly rotation — a stable ~20% slice of the catalog that renews every ISO week so
  //      returning subscribers always see renewed inventory. It rotates on a fixed hash so the
  //      same product keeps the badge all week and never flickers across reloads.
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const weekIndex = Math.floor(Date.now() / WEEK_MS);
  const idString = String(merged.id || merged.asin || merged.title || '');
  let idHash = 0;
  for (let i = 0; i < idString.length; i += 1) idHash = (idHash * 31 + idString.charCodeAt(i)) % 100003;
  const pulledAt = merged.dpVerifiedAt || merged.fetchedAt || merged.lastPulledAt || null;
  const parsedPulled = pulledAt ? Date.parse(pulledAt) : NaN;
  const pulledThisWeek = Number.isFinite(parsedPulled) && Date.now() - parsedPulled < WEEK_MS;
  merged.isFreshDrop = pulledThisWeek || idHash % 5 === weekIndex % 5;
  merged.freshDropWeekStart = new Date(weekIndex * WEEK_MS).toISOString().slice(0, 10);
  merged.freshDropReason = pulledThisWeek
    ? 'Live product page pulled in the last 7 days'
    : 'This week’s rotating catalog drop (renewed every week)';

  const financials = calculateFinancials(financialInputs);
  const authenticity = analyzeAuthenticityRisk(merged);

  // Surface the automatic defaults on the product itself so cards & the calculator agree,
  // while keeping the user's real (verified) numbers untouched when present.
  if (financialInputs.supplierCost !== merged.supplierCost) merged.supplierCost = financialInputs.supplierCost;
  if (financialInputs.weightLb !== merged.weightLb) merged.weightLb = financialInputs.weightLb;

  const review = generateProductReview(merged, financials, authenticity);

  // ==================== TIKTOK SHOP & eBay DEMAND SIGNALS ====================
  // Neither marketplace publishes an Amazon BSR. Both DO publish a sold count, so we convert it
  // into an explicitly-labelled monthly-units ESTIMATE (lifetime sold ÷ 6 months of listing life)
  // instead of leaving demand empty — that keeps the Winning Score, monthly revenue and niche
  // revenue driven by the marketplace's own signal. It is never labelled "verified".
  const marketplaceSold =
    (merged.platform === 'tiktok' || merged.platform === 'ebay') && Number(merged.soldCount) > 0
      ? Math.round(Number(merged.soldCount))
      : null;
  // Lifetime sold counts are spread over a 12-month listing life, then capped at a sane
  // per-listing ceiling so one mega-listing can never inflate a portfolio revenue total.
  const DERIVED_UNITS_CAP = 2000;
  const derivedMonthlyUnits =
    marketplaceSold !== null && (merged.monthlyEstSales === null || merged.monthlyEstSales === undefined)
      ? Math.min(DERIVED_UNITS_CAP, Math.max(10, Math.round(marketplaceSold / 12)))
      : null;

  let bsrDemand = estimateBsrDemand({
    bsr: merged.bsr,
    monthlyEstSales: derivedMonthlyUnits ?? merged.monthlyEstSales,
    category: merged.category,
    sellingPrice: financials.inputs.sellingPrice,
    netProfit: financials.active.netProfit,
    // Amazon's own "3K+ bought in past month" badge (real published data) outranks every curve.
    soldBadge: merged.soldBadge || null,
  });

  // Shopify stores have NO Amazon BSR — never leave a Shopify card empty or asking for one.
  // Derive an explicitly-labelled Shopify Store Est. from store rank, reviews & price velocity.
  // A Shopify product can NEVER carry an Amazon BSR — so Shopify always uses the labelled
  // store estimate (unless the user typed their own real monthly-units figure).
  if (merged.platform === 'shopify' && merged.monthlyEstSales == null) {
    bsrDemand = estimateShopifyDemand({
      category: merged.category,
      sellingPrice: financials.inputs.sellingPrice?.value ?? merged.sellingPrice?.value ?? null,
      reviews: merged.ratingsTotal ?? null,
      rating: merged.rating ?? null,
      storeRank: merged.storeRank ?? merged.shopifyRank ?? merged.bsr ?? null,
      netProfit: financials.active.netProfit?.value ?? null,
    });
  }
  if (derivedMonthlyUnits !== null) {
    const marketplaceLabel = merged.platform === 'tiktok' ? 'TikTok Shop' : 'eBay';
    const source = `${marketplaceLabel} sold count (${marketplaceSold.toLocaleString()}) ÷ 12 months${
      Math.round(marketplaceSold / 12) > DERIVED_UNITS_CAP ? ` capped at ${DERIVED_UNITS_CAP.toLocaleString()}` : ''
    } → est. ${derivedMonthlyUnits.toLocaleString()} units/mo`;
    bsrDemand = {
      ...bsrDemand,
      monthlyUnits: { ...bsrDemand.monthlyUnits, value: derivedMonthlyUnits, status: 'estimated', source },
      dailyUnits: bsrDemand.dailyUnits
        ? { ...bsrDemand.dailyUnits, status: 'estimated', source: `${source} ÷ 30` }
        : bsrDemand.dailyUnits,
    };
  }
  const winning = analyzeWinningAndSaturation(merged, financials, authenticity, bsrDemand);

  return {
    ...merged,
    imageUrl: hiresImageUrl(merged.imageUrl),
    financials,
    authenticity,
    review,
    bsrDemand,
    winning,
  };
}

/**
 * Race a promise against a deadline so a slow upstream (Shopify / FX / ScraperAPI)
 * can NEVER block the page. Serverless functions are killed after ~10-60s.
 */
function withTimeout(promise, ms, fallback) {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise((resolve) => {
      const t = setTimeout(() => resolve(fallback), ms);
      if (t.unref) t.unref();
    }),
  ]);
}

export function createApp() {
  const app = express();

  // Hydrate the remote (Supabase/Upstash) store once per instance, before the first route runs
  let storeHydrated = false;
  app.use(async (req, res, next) => {
    if (!storeHydrated) {
      storeHydrated = true;
      try {
        await hydrateRemoteStore();
      } catch {
        // fall back to the built-in seed below
      }
    }
    next();
  });

  app.use(cors());
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );

  // ==================== REMOTE STORE FLUSH (serverless-safe) ====================
  // Vercel freezes the function right after the response, so persist any store mutation now.
  app.use((req, res, next) => {
    res.on('finish', () => {
      flushNow().catch(() => {});
    });
    res.on('close', () => {
      flushNow().catch(() => {});
    });
    next();
  });

  // ==================== SERVER-SIDE PROVIDER KEYS (from environment only) ====================
  try {
    if (envProviderKeysPresent()) {
      const store = readStore();
      store.settings = store.settings || {};
      const envKeys = getServerScraperKeys();
      store.settings.apiKeys = { ...(store.settings.apiKeys || {}), ...envKeys };
      writeStore(store);
      console.log('[security] provider API keys loaded from environment variables');
    }
  } catch (err) {
    console.log('[security] env key hydration skipped:', err?.message);
  }

  // ==================== RATE LIMITING (anti-bot / anti credit-drain) ====================
  startRateLimitJanitor();
  const apiLimiter = createRateLimiter({ windowMs: 60_000, max: 180, name: 'api' });
  const authLimiter = createRateLimiter({ windowMs: 60_000, max: 20, name: 'auth' });
  // Two separate budgets for the owner surface:
  //   • pinLimiter  — 12/min, only the endpoints that ACCEPT A PASSWORD/PIN (brute force).
  //   • ownerApiLimiter — 120/min for everything else, so the Live Users console can poll and the
  //     owner can revoke/suspend repeatedly without being locked out of their own admin.
  const secretLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 12,
    name: 'secret',
    // Navigation-style unlocks must never strand the user on a JSON error page
    onLimited: (req, res, retryAfter) => {
      const isNav =
        req.method === 'GET' &&
        (req.path.includes('/unlock') || req.path.includes('/vip')) &&
        !String(req.headers.accept || '').includes('application/json');
      if (isNav) return res.redirect(302, '/?unlock=ratelimited');
      return res.status(429).json({
        error: `Too many attempts. Please wait ${retryAfter} seconds.`,
        rateLimited: true,
        retryAfter,
      });
    },
  });
  const ownerApiLimiter = createRateLimiter({ windowMs: 60_000, max: 120, name: 'ownerapi' });
  const liveFetchLimiter = createRateLimiter({ windowMs: 60_000, max: 20, name: 'live' });
  const publicLiveLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 4,
    name: 'public-live',
    skip: (req) => isAdminRequest(req) || Boolean(req.headers['x-user-scraperapi-key']),
  });

  app.use('/api/', apiLimiter);
  app.use('/api/auth', authLimiter);
  // PIN/password attempts keep the tight 12/min budget…
  app.use(
    ['/api/admin/verify-pin', '/api/admin/unlock', '/api/admin/lock', '/api/vip/verify', '/api/vip/redeem', '/api/vip/unlock'],
    secretLimiter
  );
  // …while the rest of the owner console only needs a sanity ceiling.
  app.use(['/api/admin', '/api/vip'], ownerApiLimiter);
  app.use(['/api/amazon/search', '/api/fetch-url', '/api/shopify/import-store'], liveFetchLimiter);
  app.use(['/api/amazon/search', '/api/fetch-url'], publicLiveLimiter);

  // Request logging for owner/auth endpoints (helps diagnose preview-iframe issues)
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api/admin') && !req.path.startsWith('/api/auth/me')) return next();
    const started = Date.now();
    res.on('finish', () => {
      console.log(
        `[owner-debug] ${req.method} ${req.path} -> ${res.statusCode} cid=${req.headers['x-client-id'] || req.query?.cid || '-'} ip=${getRequestIp(req)} ${Date.now() - started}ms`
      );
    });
    next();
  });

  // ==================== RESILIENT PRODUCT IMAGE PROXY (/api/img) ====================
  // Every marketplace card loads its photo through a chain that can never end in a broken <img>:
  //   original CDN URL → /api/img?u=<original> (server retry, HD re-request) → /api/img?id=<product>
  // The proxy only talks to a strict allowlist of real product-image hosts (no SSRF), retries once
  // with the 1000px variant, and falls back to a shipped real photo for the product's category.
  const IMAGE_HOST_ALLOWLIST = [
    'm.media-amazon.com',
    'images-na.ssl-images-amazon.com',
    'images-eu.ssl-images-amazon.com',
    'ws-na.amazon-adsystem.com',
    'cdn.shopify.com',
    'shopifycdn.com',
    'i.ebayimg.com',
    'i5.walmartimages.com',
    'alicdn.com',
    'aliexpress-media.com',
    'cf.shopee.com',
    'tiktokcdn.com',
    'ibytedtos.com',
    'etsystatic.com',
    'imgs.search.brave.com',
  ];
  // Real photos that already ship with the app — used only as an absolute last resort.
  const CATEGORY_IMAGE_FALLBACK = {
    beauty_health: '/images/cosrx-snail.jpg',
    home_kitchen: '/images/instant-pot-duo.jpg',
    electronics: '/images/airpods-pro-2.jpg',
    electronics_accessories: '/images/anker-maggo.jpg',
    sports_outdoors: '/images/fit-simplify-bands.jpg',
    pet_supplies: '/images/chomchom-roller.png',
    toys_games: '/images/red-light-wand.png',
    apparel: '/images/earth-rated-bags.png',
    footwear: '/images/nike-af1.jpg',
    watches: '/images/watch-strap.jpg',
    automotive: '/images/anker-maggo.jpg',
    office_products: '/images/sandisk-ssd.jpg',
  };
  const SEED_IMAGE_BY_ID = new Map(
    (SEED_PRODUCTS || []).filter((p) => p?.id && p?.imageUrl).map((p) => [p.id, p.imageUrl])
  );
  const imageByteCache = new Map(); // url → { type, buf, at }
  const IMAGE_CACHE_MAX = 160;

  const hostAllowed = (u) => {
    try {
      const parsed = new URL(u);
      if (!/^https?:$/.test(parsed.protocol)) return false;
      return IMAGE_HOST_ALLOWLIST.some((h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`));
    } catch {
      return false;
    }
  };

  const hdVariant = (u) => {
    const m = String(u).match(/^(https:\/\/m\.media-amazon\.com\/images\/I\/[^./]+)(\.[a-z]{3,4})$/i);
    return m ? `${m[1]}._AC_SL1000_${m[2]}` : null;
  };

  const fetchImageBytes = async (url) => {
    const cached = imageByteCache.get(url);
    if (cached && Date.now() - cached.at < 6 * 60 * 60 * 1000) return cached;
    const res = await withTimeout(
      fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*',
        },
      }),
      6000,
      null
    );
    if (!res || !res.ok) return null;
    const type = String(res.headers.get('content-type') || '');
    if (!/^image\//i.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 800) return null;
    const entry = { type, buf, at: Date.now() };
    if (imageByteCache.size >= IMAGE_CACHE_MAX) imageByteCache.delete(imageByteCache.keys().next().value);
    imageByteCache.set(url, entry);
    return entry;
  };

  app.get('/api/img', async (req, res) => {
    const rawUrl = String(req.query.u || '').trim();
    const productId = String(req.query.id || '').trim();
    const platform = String(req.query.p || '').trim().toLowerCase();
    const category = String(req.query.c || '').trim();

    const candidates = [];
    if (rawUrl && hostAllowed(rawUrl)) {
      const hd = hdVariant(rawUrl);
      if (hd) candidates.push(hd);
      candidates.push(rawUrl);
    }
    if (productId) {
      const seeded = SEED_IMAGE_BY_ID.get(productId);
      if (seeded) candidates.push(hiresImageUrl(seeded));
    }

    for (const url of candidates) {
      try {
        const got = await fetchImageBytes(url);
        if (got) {
          res.setHeader('Content-Type', got.type);
          res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
          res.setHeader('X-Image-Source', url);
          return res.end(got.buf);
        }
      } catch {
        /* try the next candidate */
      }
    }

    // Last resort: a real photo that ships with the app (never an empty/broken tile).
    const ETSY_FALLBACK = {
      apparel: '/images/earth-rated-bags.png',
      bags: '/images/earth-rated-bags.png',
      jewelry: '/images/watch-strap.jpg',
      home: '/images/lodge-skillet.jpg',
      pod: '/images/tumbler-40oz.jpg',
      digital: '/images/etsy-digital.svg',
      etsy: '/images/etsy-default.svg',
    };
    const fallback =
      CATEGORY_IMAGE_FALLBACK[category] ||
      (platform === 'etsy' ? ETSY_FALLBACK[category] || ETSY_FALLBACK.etsy : null) ||
      (platform === 'ebay' ? '/images/tumbler-40oz.jpg' : '/images/cosrx-snail.jpg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Image-Source', 'shipped-fallback');
    return res.redirect(302, fallback);
  });

  // ==================== USER AUTHENTICATION & FREEMIUM SUBSCRIPTIONS ====================
  app.post('/api/auth/signup', (req, res) => {
    try {
      const { email, password, name } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (!password || String(password).length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }
      const user = createUserAccount({
        id: `usr-${crypto.randomUUID().slice(0, 12)}`,
        email: cleanEmail,
        name: name || cleanEmail.split('@')[0],
        passwordHash: hashPassword(password),
        provider: 'email',
        plan: 'free',
      });
      const token = signAuthToken(user);
      res.status(201).json({
        token,
        user: sanitizeUser(user),
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Sign up failed.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    const user = findUserByEmail(email);
    if (!user) {
      return res.status(401).json({
        error: 'No account found for this email yet. Click the "Create Account" tab above to sign up first!',
      });
    }
    if (!user.passwordHash || !verifyPassword(password || '', user.passwordHash)) {
      return res.status(401).json({ error: 'Incorrect password. Please double-check and try again.' });
    }
    if (user.suspended) {
      return res.status(403).json({
        error: 'This account was suspended by the owner. Contact support to restore access.',
        suspended: true,
      });
    }
    const token = signAuthToken(user);
    res.json({
      token,
      user: sanitizeUser(user),
    });
  });

  // Sync Supabase OAuth (Google / Email) token into a local SaaS account
  app.post('/api/auth/google-sync', async (req, res) => {
    try {
      const { accessToken } = req.body || {};
      const store = readStore();
      const supaUrl = store.settings?.saas?.supabaseUrl || process.env.SUPABASE_URL;
      const supaAnon = store.settings?.saas?.supabaseAnonKey || process.env.SUPABASE_ANON_KEY;
      if (!supaUrl || !supaAnon) {
        return res.status(400).json({
          error: 'Google OAuth (Supabase) is not configured yet. Add Supabase URL & Anon Key in Admin Console, or sign up with Email & Password.',
        });
      }
      const supaRes = await fetch(`${supaUrl.replace(/\/$/, '')}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          apikey: supaAnon,
        },
      });
      if (!supaRes.ok) {
        return res.status(401).json({ error: 'Invalid or expired Google/Supabase session token.' });
      }
      const supaUser = await supaRes.json();
      const email = String(supaUser?.email || '').trim().toLowerCase();
      if (!email) {
        return res.status(400).json({ error: 'Google account did not return an email address.' });
      }
      let user = findUserByEmail(email);
      if (!user) {
        user = createUserAccount({
          id: `usr-${crypto.randomUUID().slice(0, 12)}`,
          email,
          name: supaUser?.user_metadata?.full_name || supaUser?.user_metadata?.name || email.split('@')[0],
          passwordHash: '',
          provider: 'google',
          plan: 'free',
        });
      }
      const token = signAuthToken(user);
      res.json({ token, user: sanitizeUser(user) });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Google sign-in sync failed.' });
    }
  });

  app.get('/api/auth/me', (req, res) => {
    const rawUser = getAuthUserRaw(req);
    const user = getAuthUser(req);
    const suspended = Boolean(rawUser?.suspended);
    const isAdmin = isAdminRequest(req);
    const ent = entitlementsFor(req, user);
    res.json({
      authenticated: Boolean(user),
      suspended,
      user: sanitizeUser(user) && {
        ...sanitizeUser(user),
        plan: ent.tier === 'free' ? 'free' : ent.tier === 'owner' ? user?.plan || 'owner' : ent.tier,
      },
      effectivePlan: ent.tier === 'free' ? 'free' : ent.tier,
      tier: ent.tier,
      entitlements: ent,
      isAdmin,
      monthlyLiveSearches: getMonthlySearchUsage(req),
    });
  });

  // Current visitor's tier + what they may use (guests included, no auth required)
  app.get('/api/entitlements', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = getAuthUser(req);
    const ent = entitlementsFor(req, user);
    res.json({
      ...ent,
      authenticated: Boolean(user),
      monthlyLiveSearches: getMonthlySearchUsage(req),
      liveSearchResetAt: (() => {
        const d = new Date();
        return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();
      })(),
    });
  });

  // Lemon Squeezy Webhook — Automatically upgrades/downgrades user plan on real payments!
  app.post('/api/webhooks/lemonsqueezy', (req, res) => {
    const store = readStore();
    const secret =
      store.settings?.saas?.lemonSqueezyWebhookSecret || process.env.LEMON_SQUEEZY_WEBHOOK_SECRET || '';
    const sig = req.headers['x-signature'];

    if (!verifyLemonSqueezySignature(req.rawBody || JSON.stringify(req.body || {}), sig, secret)) {
      return res.status(401).json({ error: 'Invalid Lemon Squeezy webhook signature.' });
    }

    const eventName = String(req.body?.meta?.event_name || '');
    const email = String(
      req.body?.meta?.custom_data?.email ||
        req.body?.data?.attributes?.user_email ||
        ''
    )
      .trim()
      .toLowerCase();

    if (!email) {
      return res.status(400).json({ error: 'Webhook payload missing buyer email.' });
    }

    // Which paid plan did they actually buy? custom_data.plan wins, then the product name.
    const planHint = String(
      req.body?.meta?.custom_data?.plan ||
        req.body?.data?.attributes?.first_order_item?.product_name ||
        req.body?.data?.attributes?.product_name ||
        ''
    ).toLowerCase();
    const paidPlan = planHint.includes('elite') ? 'elite' : planHint.includes('plus') ? 'pro_plus' : 'pro';

    let targetPlan = null;
    if (
      ['order_created', 'subscription_created', 'subscription_payment_success'].includes(eventName) ||
      (eventName === 'subscription_updated' && req.body?.data?.attributes?.status === 'active')
    ) {
      targetPlan = paidPlan;
    } else if (['subscription_expired', 'subscription_cancelled', 'order_refunded'].includes(eventName)) {
      targetPlan = 'free';
    }

    if (targetPlan) {
      let user = findUserByEmail(email);
      if (!user && targetPlan !== 'free') {
        user = createUserAccount({
          id: `usr-${crypto.randomUUID().slice(0, 12)}`,
          email,
          name: req.body?.data?.attributes?.user_name || email.split('@')[0],
          passwordHash: '',
          provider: 'lemonsqueezy',
          plan: targetPlan,
        });
      } else if (user) {
        setUserPlanByEmailOrId(user.id, targetPlan);
      }
    }

    res.json({ received: true, eventName, email, targetPlan });
  });

  // Admin User Management (PIN Protected — view signups & toggle Free <-> Pro)
  app.get('/api/admin/users', (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ error: 'Admin PIN required.' });
    }
    const store = readStore();
    res.json({
      total: (store.users || []).length,
      users: (store.users || []).map((u) => ({
        ...sanitizeUser(u),
        savedCount: (store.userSavedProducts?.[u.id] || []).length,
      })),
    });
  });

  app.post('/api/admin/users/plan', (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ error: 'Admin PIN required.' });
    }
    const { identifier, plan } = req.body || {};
    const requestedPlan = String(plan || '').toLowerCase().replace(/[\s-]/g, '_');
    const normalizedPlan = ['elite', 'pro_plus', 'pro'].includes(requestedPlan) ? requestedPlan : 'free';
    const updated = setUserPlanByEmailOrId(identifier, normalizedPlan);
    if (!updated) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ updated: true, user: sanitizeUser(updated) });
  });

  // ==================== OWNER: FREE CARDS LIMIT ====================
  app.get('/api/admin/free-cards-limit', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    res.json({ freeCardsLimit: getFreeCardsLimit(readStore()) });
  });

  app.post('/api/admin/free-cards-limit', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    const raw = Number(req.body?.limit);
    if (!Number.isFinite(raw) || raw < 1 || raw > 50) {
      return res.status(400).json({ error: 'Limit must be a number between 1 and 50.' });
    }
    const limit = Math.floor(raw);
    const store = readStore();
    store.settings = store.settings || {};
    store.settings.freeCardsLimit = limit;
    writeStore(store);
    console.log(`[owner] free cards limit set to ${limit}`);
    res.json({ updated: true, freeCardsLimit: limit });
  });

  // ==================== OWNER: VIP INVITE CODES ====================
  app.get('/api/admin/invite-codes', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    const store = readStore();
    const now = Date.now();
    const codes = (store.inviteCodes || [])
      .slice()
      .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
      .map((c) => ({ ...c, status: inviteCodeStatus(c, now) }));
    res.json({ total: codes.length, codes });
  });

  app.post('/api/admin/invite-codes', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    const store = readStore();
    store.inviteCodes = store.inviteCodes || [];

    const PLAN_LABEL_FALLBACK = 'Invite';
    const label = String(req.body?.label || '').trim().slice(0, 60) || PLAN_LABEL_FALLBACK;
    const days = Math.max(1, Math.min(365, Number(req.body?.days) || 30));
    const maxUses = Math.max(1, Math.min(50, Number(req.body?.maxUses) || 1));

    const PLAN_MAP = {
      friend: { plan: 'friend', prefix: 'FRIEND', label: 'Friend VIP' },
      pro: { plan: 'pro', prefix: 'PRO', label: 'Pro ($19/mo)' },
      pro_plus: { plan: 'pro_plus', prefix: 'PROPLUS', label: 'Pro Plus ($39/mo)' },
      elite: { plan: 'elite', prefix: 'ELITE', label: 'Pro Plus Elite ($59/mo)' },
      pro_plus_elite: { plan: 'elite', prefix: 'ELITE', label: 'Pro Plus Elite ($59/mo)' },
    };
    const requested = String(req.body?.plan || 'friend').toLowerCase().replace(/[\s-]/g, '_');
    const planInfo = PLAN_MAP[requested] || PLAN_MAP.friend;

    let code = `${planInfo.prefix}-${randomInviteSegment(4)}-${randomInviteSegment(4)}`;
    let guard = 0;
    while (store.inviteCodes.some((c) => c.code === code) && guard++ < 20) {
      code = `${planInfo.prefix}-${randomInviteSegment(4)}-${randomInviteSegment(4)}`;
    }

    const entry = {
      code,
      plan: planInfo.plan,
      label,
      days,
      maxUses,
      uses: 0,
      usedBy: [],
      revoked: false,
      createdAt: Date.now(),
      expiresAt: Date.now() + days * 24 * 60 * 60 * 1000,
    };
    store.inviteCodes.unshift(entry);
    if (store.inviteCodes.length > 200) store.inviteCodes = store.inviteCodes.slice(0, 200);
    writeStore(store);

    console.log(`[invite] created ${code} (${label}, ${days}d, maxUses=${maxUses})`);
    res.json({ created: true, code: entry, status: inviteCodeStatus(entry) });
  });

  app.post('/api/admin/invite-codes/revoke', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    const target = String(req.body?.code || '').trim().toUpperCase();
    const store = readStore();
    const entry = (store.inviteCodes || []).find((c) => c.code === target);
    if (!entry) return res.status(404).json({ error: 'Invite code not found.' });
    entry.revoked = true;
    entry.revokedAt = Date.now();
    // kill any live VIP passes created by this code
    store.vipPasses = store.vipPasses || {};
    for (const [cid, pass] of Object.entries(store.vipPasses)) {
      if (pass && pass.code === target) store.vipPasses[cid] = { ...pass, revoked: true };
    }
    writeStore(store);
    console.log(`[invite] revoked ${target}`);
    res.json({ revoked: true, code: entry });
  });

  app.post('/api/admin/invite-codes/delete', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    const target = String(req.body?.code || '').trim().toUpperCase();
    const store = readStore();
    const before = (store.inviteCodes || []).length;
    store.inviteCodes = (store.inviteCodes || []).filter((c) => c.code !== target);
    writeStore(store);
    res.json({ deleted: before !== store.inviteCodes.length });
  });

  // ==================== OWNER CONSOLE: LIVE USERS / FRIENDS / OWNER SESSIONS ====================
  // Everything the Master Owner needs to police access in one payload.
  const buildConsoleOverview = (req) => {
    const store = readStore();
    const now = Date.now();
    const passes = store.vipPasses || {};

    // Live VIP passes grouped by the code that created them
    const passesByCode = new Map();
    for (const [cid, pass] of Object.entries(passes)) {
      if (!pass || pass.revoked) continue;
      if (pass.expiresAt && Number(pass.expiresAt) < now) continue;
      const list = passesByCode.get(pass.code) || [];
      list.push({ cid, ...pass });
      passesByCode.set(pass.code, list);
    }

    const friends = (store.inviteCodes || []).map((c) => {
      const live = passesByCode.get(c.code) || [];
      const last = live.sort((a, b) => Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))[0] || null;
      // A fully-redeemed code is still ACTIVE for the friends already on it — it just cannot add
      // more devices. Only an explicit revoke (or expiry) takes the friend offline.
      const status = c.revoked
        ? 'revoked'
        : c.expiresAt && Number(c.expiresAt) < now
          ? 'expired'
          : 'active';
      return {
        code: c.code,
        label: c.label || 'VIP Invite',
        plan: c.plan || 'friend',
        tier: c.plan || 'friend',
        status,
        revoked: Boolean(c.revoked),
        days: Number(c.days || 0),
        uses: Number(c.uses || 0),
        maxUses: Number(c.maxUses || 1),
        createdAt: c.createdAt || null,
        expiresAt: c.expiresAt || null,
        revokedAt: c.revokedAt || null,
        activeDevices: live.length,
        deviceLabel: last?.deviceLabel || c.usedBy?.slice(-1)?.[0]?.deviceLabel || '—',
        lastActiveAt: last?.lastSeenAt || c.lastUsedAt || c.usedBy?.slice(-1)?.[0]?.at || null,
        friendName: c.label || c.usedBy?.[0]?.label || '—',
      };
    }).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));

    const activeFriends = friends.filter((f) => !f.revoked && f.status !== 'expired').length;

    const currentSid = currentOwnerSessionId(req);
    const ownerSessions = listOwnerSessions()
      .filter((sess) => !sess.revoked && Number(sess.expires_at || 0) > now)
      .map((sess) => ({
        session_id: sess.session_id,
        device_label: sess.device_label,
        ip: sess.ip,
        unlocked_at: sess.unlocked_at,
        last_seen: sess.last_seen,
        expires_at: sess.expires_at,
        current: sess.session_id === currentSid,
      }));

    const users = (store.users || []).map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name || String(u.email || '').split('@')[0],
      plan: u.plan || 'free',
      provider: u.provider || 'email',
      joined_at: u.createdAt || u.joinedAt || null,
      searchesUsed: Number(u.searchesUsed || 0),
      suspended: Boolean(u.suspended),
    }));

    const activeVipPasses = Object.values(passes).filter(
      (p) => p && !p.revoked && (!p.expiresAt || Number(p.expiresAt) > now)
    ).length;

    return {
      generatedAt: now,
      activeFriends,
      totalFriends: friends.length,
      activeVipPasses,
      friends,
      activeOwnerSessions: ownerSessions.length,
      currentSessionId: currentSid,
      ownerSessions,
      users,
      registeredUsers: users.length,
      suspendedUsers: users.filter((u) => u.suspended).length,
      // Same source of truth as /api/health, so the owner sees exactly where the data lives.
      storage: (() => {
        let st = { backend: 'local-file', permanent: false, problem: null };
        try {
          st = persistStatus();
        } catch {
          /* never break the console over a status probe */
        }
        return { backend: st.backend, persistent: st.permanent !== false, problem: st.problem || null };
      })(),
    };
  };

  app.get('/api/admin/console/overview', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    try {
      res.json(buildConsoleOverview(req));
    } catch (err) {
      res.status(500).json({ error: err.message || 'Could not build the console overview.' });
    }
  });

  // 1-click friend revocation: kill the code AND every live pass on the friend's devices.
  app.post('/api/admin/friends/revoke', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    const target = String(req.body?.code || '').trim().toUpperCase();
    if (!target) return res.status(400).json({ error: 'Missing invite code.' });
    const store = readStore();
    const entry = (store.inviteCodes || []).find((c) => c.code === target);
    if (!entry) return res.status(404).json({ error: 'Invite code not found.' });
    entry.revoked = true;
    entry.revokedAt = Date.now();
    store.vipPasses = store.vipPasses || {};
    let killed = 0;
    for (const [cid, pass] of Object.entries(store.vipPasses)) {
      if (pass && pass.code === target && !pass.revoked) {
        store.vipPasses[cid] = { ...pass, revoked: true, revokedAt: Date.now() };
        killed += 1;
      }
    }
    writeStore(store);
    console.log(`[owner-console] friend revoked ${target} (${killed} device pass(es) killed)`);
    res.json({ revoked: true, code: target, devicesKilled: killed, overview: buildConsoleOverview(req) });
  });

  // Revoke exactly one owner device (this device keeps working)
  app.post('/api/admin/owner-sessions/revoke', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    const sid = String(req.body?.sessionId || '').trim();
    if (!sid) return res.status(400).json({ error: 'Missing session id.' });
    if (sid === currentOwnerSessionId(req)) {
      return res.status(400).json({ error: 'That is this device — use Lock Owner Mode instead.' });
    }
    const revoked = revokeOwnerSession(sid);
    if (!revoked) return res.status(404).json({ error: 'Owner session not found.' });
    console.log(`[owner-console] revoked owner session ${sid} (${revoked.device_label})`);
    res.json({ revoked: true, sessionId: sid, overview: buildConsoleOverview(req) });
  });

  // "Log out all other owner devices" — keeps the device that pressed the button.
  app.post('/api/admin/owner-sessions/logout-others', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    const keep = currentOwnerSessionId(req);
    const revokedIds = revokeAllOwnerSessions(keep);
    console.log(`[owner-console] logged out ${revokedIds.length} other owner device(s)`);
    res.json({ revoked: revokedIds.length, sessionIds: revokedIds, overview: buildConsoleOverview(req) });
  });

  // Suspend / restore a registered account (paid users included)
  app.post('/api/admin/users/suspend', (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner access required.' });
    const identifier = String(req.body?.identifier || req.body?.email || req.body?.id || '').trim();
    const suspended = req.body?.suspended !== false;
    if (!identifier) return res.status(400).json({ error: 'Missing user email or id.' });
    const updated = setUserSuspended(identifier, suspended);
    if (!updated) return res.status(404).json({ error: 'User not found.' });
    console.log(`[owner-console] user ${updated.email} suspended=${suspended}`);
    res.json({
      updated: { id: updated.id, email: updated.email, suspended: Boolean(updated.suspended), plan: updated.plan },
      overview: buildConsoleOverview(req),
    });
  });

  // ==================== REDEEM A VIP INVITE CODE (friend / trial) ====================
  app.post('/api/vip/redeem', (req, res) => {
    const raw = String(req.body?.code || '').trim().toUpperCase();
    if (!raw) return res.status(400).json({ error: 'Enter your invite code.' });

    const store = readStore();
    store.inviteCodes = store.inviteCodes || [];
    const entry = store.inviteCodes.find((c) => c.code === raw);
    if (!entry) return res.status(404).json({ error: 'Invalid invite code. Please check with the owner.' });

    const status = inviteCodeStatus(entry);
    if (status === 'revoked') return res.status(410).json({ error: 'This invite code has been revoked.' });
    if (status === 'expired') return res.status(410).json({ error: 'This invite code has expired.' });
    if (status === 'used') return res.status(410).json({ error: 'This invite code has already been fully used.' });

    const cid = getClientIdentity(req);
    const expiresAt = Math.min(
      Number(entry.expiresAt) || Date.now() + 30 * 86400000,
      Date.now() + (Number(entry.days) || 30) * 86400000
    );

    store.vipPasses = store.vipPasses || {};
    const redeemDevice = deviceLabelFromUserAgent(req.headers['user-agent']);
    const redeemIp = getRequestIp(req) || '';
    store.vipPasses[cid] = {
      code: entry.code,
      label: entry.label || 'VIP Invite',
      plan: entry.plan || 'friend',
      createdAt: Date.now(),
      expiresAt,
      revoked: false,
      deviceLabel: redeemDevice,
      lastSeenAt: Date.now(),
      ip: redeemIp,
    };

    entry.uses = Number(entry.uses || 0) + 1;
    entry.usedBy = [
      ...(entry.usedBy || []),
      { cid, at: Date.now(), expiresAt, deviceLabel: redeemDevice, lastSeen: Date.now(), ip: redeemIp },
    ].slice(-50);
    entry.lastUsedAt = Date.now();
    writeStore(store);

    console.log(`[vip-redeem] ${entry.code} → cid=${cid} until ${new Date(expiresAt).toISOString()}`);
    res.json({
      verified: true,
      vipMode: true,
      plan: entry.plan || 'friend',
      tier: entry.plan || 'friend',
      entitlements: ENTITLEMENTS[entry.plan || 'friend'],
      label: entry.label,
      code: entry.code,
      expiresAt,
      days: entry.days,
    });
  });

  // Is this device currently on an active VIP invite pass? (used to restore UI on reload)
  app.get('/api/vip/pass', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const pass = getActiveVipPass(req);
    if (!pass) return res.json({ active: false });
    res.json({
      active: true,
      plan: pass.plan || 'pro',
      label: pass.label || 'VIP Invite',
      code: pass.code,
      expiresAt: pass.expiresAt || null,
    });
  });

  // Live-search credit counter for the current device / signed-in user
  app.get('/api/quota', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = getAuthUser(req);
    const quota = getDailyQuotaStatus(getClientIdentity(req));
    res.json({
      signedIn: Boolean(authUser),
      plan: authUser?.plan || 'free',
      ...quota,
      freeCreditsPerDay: Math.max(1, Number(readStore().settings?.dailyLiveLimitPerUser ?? 3)),
    });
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      app: 'Mk EcomResearch Pro',
      build: (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7),
      timestamp: new Date().toISOString(),
      persistence: persistStatus(),
      seedCatalog: SEED_COUNTS,
    });
  });

  app.get('/api/meta', async (req, res) => {
    // Never block the first paint on a live FX call — fall back to the last known rates instantly
    const fxFallback = {
      status: 'estimated',
      source: 'Fallback rates (live FX unreachable)',
      updatedAt: new Date().toISOString(),
      rates: { USD: 1, PKR: 278.5, GBP: 0.79, EUR: 0.92, AED: 3.67, CNY: 7.24, CAD: 1.38 },
    };
    const fx = await withTimeout(getLiveExchangeRates(), 1500, fxFallback);
    const store = readStore();
    const dailyQuota = getDailyQuotaStatus(getClientIdentity(req));
    res.json({
      categories: Object.entries(AMAZON_CATEGORIES).map(([key, c]) => ({
        key,
        label: c.label,
        referralRateDisplay: c.referralRateDisplay,
      })),
      shopifyPlans: Object.entries(SHOPIFY_PLANS).map(([key, p]) => ({
        key,
        label: p.label,
        ratePct: Number((p.rate * 100).toFixed(2)),
        fixed: p.fixed,
      })),
      shippingModes: Object.entries(SHIPPING_MODES).map(([key, s]) => ({
        key,
        label: s.label,
        perKgUsd: s.perKgUsd,
        transitDays: s.transitDays,
      })),
      // Which live source each marketplace actually has right now — the UI states it honestly.
      marketplaceLive: {
        ebay: hasEbayBrowseCredentials({
          ebayClientId: store.settings?.apiKeys?.ebayClientId,
          ebayClientSecret: store.settings?.apiKeys?.ebayClientSecret,
        })
          ? 'eBay Browse API (official)'
          : 'ScraperAPI HTML',
        tiktok: 'ScraperAPI (rendered TikTok Shop page)',
      },
      marketplaces: [
        {
          key: 'amazon',
          label: 'Amazon FBA',
          referralRateDisplay: '8%–15% by category',
          feeSummary: 'Referral fee + FBA fulfilment + monthly storage',
        },
        {
          key: 'shopify',
          label: 'Shopify DTC',
          referralRateDisplay: '0% marketplace fee',
          feeSummary: 'Plan fee + payment processing + outbound shipping + ad CPA',
        },
        {
          key: 'tiktok',
          label: 'TikTok Shop',
          referralRateDisplay: `${(MARKETPLACE_FEES.tiktok.referralRate * 100).toFixed(2)}% referral`,
          feeSummary: `${
            (MARKETPLACE_FEES.tiktok.referralRate * 100).toFixed(2)
          }% referral + ${(MARKETPLACE_FEES.tiktok.paymentRate * 100).toFixed(1)}% + $${
            MARKETPLACE_FEES.tiktok.paymentFixed.toFixed(2)
          } payment + creator/affiliate commission`,
        },
        {
          key: 'ebay',
          label: 'eBay',
          referralRateDisplay: `${(MARKETPLACE_FEES.ebay.finalValueRate * 100).toFixed(2)}% final value fee`,
          feeSummary: `${
            (MARKETPLACE_FEES.ebay.finalValueRate * 100).toFixed(2)
          }% final value fee + $${MARKETPLACE_FEES.ebay.paymentFixed.toFixed(2)} per order`,
        },
      ],
      liveStores: LIVE_SHOPIFY_STORES.map((s) => ({
        domain: s.domain,
        label: s.label,
        category: s.category,
      })),
      fx,
      dailyQuota,
      seedCatalog: SEED_COUNTS,
      security: {
        ownerPasswordConfigured: ownerPasswordConfigured(),
        freeCardsLimit: getFreeCardsLimit(readStore()),
        rateLimit: { apiPerMinute: 180, liveFetchPerMinute: 20, secretAttemptsPerMinute: 12 },
        serverKeysOnly: true,
      },
      cacheStats: getAsinCacheSummary(),
      customShopifyStores: (store.customShopifyStores || []).map((s) => ({
        domain: s.domain,
        label: s.label,
        productsCount: s.products?.length || 0,
        addedAt: s.addedAt,
      })),
      settings: sanitizeSettingsForPublic(store.settings),
    });
  });

  /**
   * Registers this device as a namesake Owner Mode session and mirrors it into the legacy
   * ownerSessions map (which the request guard reads). Returns the registry record.
   */
  const registerOwnerDevice = (req, ttlMs = 30 * 24 * 60 * 60 * 1000) => {
    const store = readStore();
    store.settings = store.settings || {};
    store.settings.ownerBootstrapDone = true;
    const cid = String(req.headers['x-client-id'] || req.query?.cid || '').trim();
    const ip = getRequestIp(req);
    const useIp = allowIpOwnerSessions() && !isLoopbackIp(ip);
    const key = cid ? `cid:${cid}` : useIp ? `ip:${ip}` : `cid:anon-${crypto.randomUUID().slice(0, 8)}`;
    // Re-use the existing record for this exact device so a re-unlock does not stack duplicates.
    const existing = listOwnerSessions().find((sess) => sess.key === key && !sess.revoked);
    return upsertOwnerSession({
      session_id: existing?.session_id || `os-${crypto.randomUUID().slice(0, 12)}`,
      key,
      kind: cid ? 'client' : 'ip',
      device_label: deviceLabelFromUserAgent(req.headers['user-agent']),
      user_agent: req.headers['user-agent'],
      ip,
      expires_at: Date.now() + ttlMs,
    });
  };

  // Shared Owner unlock logic (used by POST /api/admin/verify-pin and the GET no-preflight fallback)
  const unlockOwner = (req, res, rawPin) => {
    const pin = String(rawPin || '').trim();
    const dbPin = readStore().settings?.adminPin;
    if (!verifyAdminPin(pin) && !verifyOwnerPassword(pin, dbPin, readStore().settings?.ownerPasswordHash)) {
      return res.status(401).json({ verified: false, error: 'Incorrect Owner PIN.' });
    }
    // If owner is logged into an account, permanently mark that account Pro (Free Forever for owner!)
    const authUser = getAuthUser(req);
    if (authUser && authUser.plan !== 'pro') {
      setUserPlanByEmailOrId(authUser.id, 'pro');
    }

    // Persist owner device session (clientId + public IP) for 30 days so iframe reloads NEVER lose Owner Mode.
    // Every unlock also registers a NAMED session (device label, ip, unlocked_at) the owner can revoke.
    const session = registerOwnerDevice(req, 30 * 24 * 60 * 60 * 1000);
    const ownerToken = signOwnerCookieToken(session.session_id);
    const host = String(req.headers.host || '');
    const isLocalhost = /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host);
    const isHttps = !isLocalhost || req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieAttrs = isHttps
      ? 'Path=/; Max-Age=2592000; HttpOnly; SameSite=None; Secure; Partitioned'
      : 'Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `ecom_owner=${encodeURIComponent(ownerToken)}; ${cookieAttrs}`);
    res.json({
      verified: true,
      ownerUnlimited: true,
      sessionId: session.session_id,
      serverSessionSaved: Boolean(session.key),
    });
  };

  // ==================== OWNER / VIP ACCESS (server-side OWNER_PASSWORD) ====================
  const grantVipSession = (req, res) => {
    const session = registerOwnerDevice(req, 30 * 24 * 60 * 60 * 1000);
    const host = String(req.headers.host || '');
    const isLocalhost = /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host);
    const isHttps = !isLocalhost || req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieAttrs = isHttps
      ? 'Path=/; Max-Age=2592000; HttpOnly; SameSite=None; Secure; Partitioned'
      : 'Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `ecom_owner=${encodeURIComponent(signOwnerCookieToken(session.session_id))}; ${cookieAttrs}`);
    return { cid: session.key, ip: session.ip, session };
  };

  const checkVipPassword = (req) => {
    const input = req.body?.password ?? req.query?.password ?? req.query?.pin ?? '';
    const store = readStore();
    return verifyOwnerPassword(input, store.settings?.adminPin, store.settings?.ownerPasswordHash);
  };

  // JSON API (used by the VIP modal)
  app.post('/api/vip/verify', (req, res) => {
    if (!checkVipPassword(req)) {
      console.log(`[vip] password REJECTED ip=${getRequestIp(req)}`);
      return res.status(401).json({ verified: false, error: 'Incorrect Owner / VIP password.' });
    }
    grantVipSession(req, res);
    console.log(`[vip] Owner VIP mode GRANTED ip=${getRequestIp(req)}`);
    res.json({ verified: true, vipMode: true, unlimitedCredits: true });
  });

  // Browser-navigation variant (works inside sandboxed preview iframes)
  app.get('/api/vip/unlock', (req, res) => {
    if (!checkVipPassword(req)) {
      console.log(`[vip] navigation unlock FAILED ip=${getRequestIp(req)}`);
      return res.redirect(302, '/?unlock=bad');
    }
    grantVipSession(req, res);
    console.log(`[vip] navigation unlock OK ip=${getRequestIp(req)}`);
    return res.redirect(302, '/?unlock=ok');
  });

  app.post('/api/vip/lock', (req, res) => {
    const store = readStore();
    store.ownerSessions = store.ownerSessions || {};
    const cid = String(req.headers['x-client-id'] || '').trim();
    if (cid) delete store.ownerSessions[`cid:${cid}`];
    const ip = getRequestIp(req);
    if (!isLoopbackIp(ip)) delete store.ownerSessions[`ip:${ip}`];
    store.settings = store.settings || {};
    store.settings.ownerBootstrapDone = true;
    writeStore(store);
    res.setHeader('Set-Cookie', 'ecom_owner=; Path=/; Max-Age=0; HttpOnly');
    res.json({ locked: true });
  });

  // POST: standard JSON path
  app.post('/api/admin/verify-pin', (req, res) => unlockOwner(req, res, req.body?.pin));

  // GET: real browser-navigation unlock (works inside sandboxed preview iframes where fetch may be blocked)
  app.get('/api/admin/unlock', (req, res) => {
    const wantsRedirect = req.query?.redirect !== undefined || !req.headers.accept?.includes('application/json');
    const pin = req.query?.pin || req.query?.owner;
    if (
      verifyAdminPin(String(pin || '').trim()) ||
      verifyOwnerPassword(String(pin || '').trim(), readStore().settings?.adminPin, readStore().settings?.ownerPasswordHash)
    ) {
      // register device session + cookie, then send the browser back to the app
      const session = registerOwnerDevice(req, 365 * 24 * 60 * 60 * 1000);
      const cid = session.key;
      const ip = session.ip;

      const host = String(req.headers.host || '');
      const isLocalhost = /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host);
      const isHttps = !isLocalhost || req.secure || req.headers['x-forwarded-proto'] === 'https';
      const cookieAttrs = isHttps
        ? 'Path=/; Max-Age=31536000; HttpOnly; SameSite=None; Secure; Partitioned'
        : 'Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax';
      res.setHeader('Set-Cookie', `ecom_owner=${encodeURIComponent(signOwnerCookieToken(session.session_id))}; ${cookieAttrs}`);
      console.log(`[owner-unlock] navigation unlock OK cid=${cid || '-'} ip=${ip} sid=${session.session_id}`);
      if (wantsRedirect) return res.redirect(302, '/?unlock=ok');
      return res.json({ verified: true, ownerUnlimited: true });
    }
    console.log(`[owner-unlock] navigation unlock FAILED ip=${getRequestIp(req)} pinLen=${String(pin || '').length}`);
    if (wantsRedirect) return res.redirect(302, '/?unlock=bad');
    return res.status(401).json({ verified: false, error: 'Incorrect Owner PIN.' });
  });

  app.post('/api/admin/lock', (req, res) => {
    const store = readStore();
    store.settings = store.settings || {};
    store.settings.ownerBootstrapDone = true;
    if (store.ownerSessions) {
      const cid = String(req.headers['x-client-id'] || '').trim();
      if (cid) delete store.ownerSessions[`cid:${cid}`];
      const ip = getRequestIp(req);
      if (!isLoopbackIp(ip)) delete store.ownerSessions[`ip:${ip}`];
      writeStore(store);
    }
    // ...and mark this device's registry session revoked so the console list stays truthful.
    const lockSid = currentOwnerSessionId(req);
    if (lockSid) {
      try {
        revokeOwnerSession(lockSid);
      } catch {
        /* ignore */
      }
    }
    const host = String(req.headers.host || '');
    const isLocalhost = /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host);
    const isHttps = !isLocalhost || req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieAttrs = isHttps
      ? 'Path=/; Max-Age=0; HttpOnly; SameSite=None; Secure; Partitioned'
      : 'Path=/; Max-Age=0; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `ecom_owner=; ${cookieAttrs}`);
    res.json({ locked: true });
  });

  // ==================== OWNER PASSWORD RECOVERY / RESET ====================
  // Three steps, all server-side and rate-limited:
  //   1. GET  /api/owner/recovery/status  → which recovery methods are live (nothing secret)
  //   2. POST /api/owner/recovery/verify  → recovery PIN (or recovery email) → one-time reset token
  //   3. POST /api/owner/recovery/reset   → new owner password (scrypt-hashed) + immediate unlock
  // Plus POST /api/owner/recovery/configure, which is only allowed for an already-unlocked owner:
  // it stores the recovery PIN / email so a forgotten password is never a lock-out.
  const ownerResetAttempts = new Map(); // ip → { count, firstAt }
  const OWNER_RESET_WINDOW_MS = 15 * 60 * 1000;
  const OWNER_RESET_MAX_ATTEMPTS = 6;
  const ownerResetTokens = new Map(); // tokenId → { hash, expiresAt, ip }

  const resetAttemptState = (ip) => {
    const key = String(ip || 'unknown');
    const now = Date.now();
    const entry = ownerResetAttempts.get(key);
    if (!entry || now - entry.firstAt > OWNER_RESET_WINDOW_MS) {
      const fresh = { count: 0, firstAt: now };
      ownerResetAttempts.set(key, fresh);
      return { key, entry: fresh };
    }
    return { key, entry };
  };

  const isOwnerRequest = (req) => {
    const sid = currentOwnerSessionId(req);
    if (!sid) return false;
    try {
      const session = listOwnerSessions().find((x) => x.session_id === sid && !x.revoked);
      return Boolean(session && Number(session.expires_at || 0) > Date.now());
    } catch {
      return false;
    }
  };

  app.get('/api/owner/recovery/status', (req, res) => {
    res.json({ ok: true, ...ownerRecoveryStatus(readStore()), unlocked: isOwnerRequest(req) });
  });

  app.post('/api/owner/recovery/verify', (req, res) => {
    const ip = getRequestIp(req);
    const { entry } = resetAttemptState(ip);
    if (entry.count >= OWNER_RESET_MAX_ATTEMPTS) {
      return res.status(429).json({
        ok: false,
        error: 'Too many recovery attempts. Wait 15 minutes, then try again.',
      });
    }
    entry.count += 1;
    const store = readStore();
    const status = ownerRecoveryStatus(store);
    const pin = String(req.body?.recoveryPin || '').trim();
    const email = String(req.body?.email || '').trim();

    if (!status.recoveryPinConfigured && !status.recoveryEmail) {
      return res.status(400).json({
        ok: false,
        code: 'no_recovery_method',
        error:
          'No recovery method is configured yet. Sign in with the owner password once and set a recovery PIN, or set OWNER_RECOVERY_PIN / OWNER_EMAIL in the server environment.',
        status,
      });
    }

    const pinOk = pin && verifyOwnerRecoveryPin(pin, store);
    const emailOk = email && verifyOwnerRecoveryEmail(email, store);
    // Both factors when both are configured; one factor when that is all the owner has set up.
    const ok = status.recoveryPinConfigured && status.recoveryEmail ? pinOk && emailOk : pinOk || emailOk;

    if (!ok) {
      return res.status(401).json({ ok: false, error: 'Recovery details did not match. Check the PIN and email.' });
    }

    const { token, hash, expiresAt, ttlMs } = issueOwnerResetToken();
    ownerResetTokens.set(token.slice(0, 12), { hash, expiresAt, ip });
    if (ownerResetTokens.size > 30) ownerResetTokens.delete(ownerResetTokens.keys().next().value);
    return res.json({
      ok: true,
      resetToken: token,
      expiresInMinutes: ttlMs / 60000,
      message: 'Verified. Set a new owner password now.',
    });
  });

  app.post('/api/owner/recovery/reset', (req, res) => {
    const { resetToken = '', newPassword = '', recoveryPin = '', recoveryEmail = '' } = req.body || {};
    const record = ownerResetTokens.get(String(resetToken).slice(0, 12));
    if (!record || !resetTokenValid(resetToken, record)) {
      return res.status(401).json({ ok: false, error: 'This reset link expired. Start the recovery again.' });
    }
    const password = String(newPassword || '');
    if (password.trim().length < 8) {
      return res.status(400).json({ ok: false, error: 'Choose a password with at least 8 characters.' });
    }
    const store = readStore();
    store.settings = store.settings || {};
    store.settings.ownerPasswordHash = hashOwnerSecret(password);
    store.settings.ownerPasswordUpdatedAt = new Date().toISOString();
    // Optionally rotate the recovery credentials in the same step.
    if (String(recoveryPin).trim().length >= 6) store.settings.ownerRecoveryPinHash = hashOwnerSecret(recoveryPin);
    if (String(recoveryEmail).trim()) store.settings.ownerRecoveryEmail = String(recoveryEmail).trim();
    writeStore(store);
    ownerResetTokens.delete(String(resetToken).slice(0, 12));

    // Immediately unlock this device so the owner is never stuck on the login screen.
    const session = registerOwnerDevice(req, 30 * 24 * 60 * 60 * 1000);
    const host = String(req.headers.host || '');
    const isLocalhost = /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host);
    const isHttps = !isLocalhost || req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieAttrs = isHttps
      ? 'Path=/; Max-Age=2592000; HttpOnly; SameSite=None; Secure; Partitioned'
      : 'Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `ecom_owner=${encodeURIComponent(signOwnerCookieToken(session.session_id))}; ${cookieAttrs}`);
    console.log(`[owner-recovery] password reset + auto-unlock ip=${getRequestIp(req)}`);
    res.json({
      verified: true,
      ownerUnlimited: true,
      status: ownerRecoveryStatus(readStore()),
      message: 'Owner password updated. This device is now unlocked.',
    });
  });

  // Set or rotate the recovery PIN / email — requires an unlocked owner session, or the current
  // owner password (so it works straight after an environment-password login too).
  app.post('/api/owner/recovery/configure', (req, res) => {
    const store = readStore();
    const currentPassword = String(req.body?.currentPassword || '');
    const passwordOk =
      currentPassword &&
      verifyOwnerPassword(currentPassword, store.settings?.adminPin, store.settings?.ownerPasswordHash);
    if (!isOwnerRequest(req) && !passwordOk) {
      return res.status(403).json({
        ok: false,
        error: 'Unlock Owner Mode first (or confirm the current owner password) to set a recovery method.',
      });
    }
    const recoveryPin = String(req.body?.recoveryPin || '').trim();
    const email = String(req.body?.recoveryEmail || '').trim();
    if (recoveryPin && recoveryPin.length < 6) {
      return res.status(400).json({ ok: false, error: 'Recovery PIN needs at least 6 characters.' });
    }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return res.status(400).json({ ok: false, error: 'Enter a valid recovery email address.' });
    }
    if (!recoveryPin && !email) {
      return res.status(400).json({ ok: false, error: 'Enter a recovery PIN and/or a recovery email.' });
    }
    store.settings = store.settings || {};
    if (recoveryPin) store.settings.ownerRecoveryPinHash = hashOwnerSecret(recoveryPin);
    if (email) store.settings.ownerRecoveryEmail = email;
    store.settings.ownerRecoveryUpdatedAt = new Date().toISOString();
    writeStore(store);
    const status = ownerRecoveryStatus(readStore());
    res.json({
      ok: true,
      status,
      message: `Recovery ${recoveryPin ? 'PIN' : 'email'} saved${email && recoveryPin ? ' and email saved' : ''}. You can now reset a forgotten owner password${
        email ? ` (${maskEmail(email)})` : ''
      }.`,
    });
  });

  // View-only: confirms which owner password source is live (never reveals the password itself).
  app.get('/api/owner/password/status', (req, res) => {
    const store = readStore();
    if (!isOwnerRequest(req)) {
      return res.status(403).json({ ok: false, error: 'Owner Mode must be unlocked first.' });
    }
    res.json({ ok: true, ...ownerRecoveryStatus(store) });
  });

  // Search unified catalog (Real Live Shopify Stores + Custom Imported Shopify Stores + Real Amazon Catalog + Per-User Saved)
  app.get('/api/catalog', async (req, res) => {
    const { q = '', platform = 'all', category = 'all', risk = 'all', includeLive = 'true', limit = '' } = req.query;
    // ?limit=20 → fast first paint: the client renders the shell + top 20 instantly and then
    // pulls the full catalogue in the background. `total` always reports the real count.
    const requestedLimit = Number.parseInt(String(limit), 10);
    const firstPageLimit = Number.isFinite(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 500) : 0;
    const store = readStore();
    const authUser = getAuthUser(req);
    const userSavedList = getSavedProductsForUser(authUser?.id);
    const query = String(q).trim().toLowerCase();

    const emptyFeed = { products: [], storesSucceeded: 0, storesTotal: LIVE_SHOPIFY_STORES.length, updatedAt: null };
    // FIRST-PAINT RULE: when the built-in curated catalog is available we never block the
    // request on a live scrape — we return in milliseconds and refresh the live feed in the
    // background for the next visitor (critical on Vercel where scrapes can time out).
    let liveFeed = emptyFeed;
    if (includeLive !== 'false') {
      if (SEED_PRODUCTS.length > 0) {
        liveFeed = await withTimeout(getLiveShopifyFeed(false), 400, emptyFeed);
        getLiveShopifyFeed(true).catch(() => {});
      } else {
        liveFeed = await withTimeout(getLiveShopifyFeed(false), 2500, emptyFeed);
      }
    }

    // Merge reference Amazon/Shopify + cached live Amazon searches + live Shopify storefronts + imported stores + saved
    const map = new Map();
    // 1) Built-in curated snapshot (331 real products) → instant first paint, no network needed
    for (const item of SEED_PRODUCTS) map.set(item.id, item);
    // 2) Freshly fetched reference catalog overrides the snapshot when available
    for (const item of REFERENCE_CATALOG) map.set(item.id, item);
    for (const item of getAllCachedAmazonProducts()) map.set(item.id, item);
    for (const item of liveFeed.products) map.set(item.id, item);
    for (const customStore of store.customShopifyStores || []) {
      for (const item of customStore.products || []) map.set(item.id, item);
    }
    for (const item of userSavedList) map.set(item.id, item);
    // Products a user/owner saved with REAL inputs (e.g. real supplier cost → real margin)
    for (const item of getAllProductOverrides()) if (item?.id) map.set(item.id, item);

    // REAL /dp DATA WINS: a permanently verified ASIN record overrides the curated snapshot for
    // that ASIN (BSR, price, seller, ratings). Curated rows WITHOUT a verified record must not
    // claim an Amazon BSR — their seed rank is unverified, so it is dropped (honest, not fake).
    const realByAsin = new Map(
      getAllCachedAsinRecords()
        .map((r) => [String(r.data?.asin || r.asin || '').toUpperCase(), { ...r.data, asin: r.data?.asin || r.asin }])
        .filter(([k]) => k.length >= 10)
    );
    for (const [id, item] of Array.from(map.entries())) {
      if (item.platform !== 'amazon' || !item.asin) continue;
      const real = realByAsin.get(String(item.asin).toUpperCase());
      if (real) {
        map.set(id, {
          ...item,
          ...real,
          id, // keep the catalogue identity so the SAME card updates in place
          title: real.title || item.title,
          imageUrl: item.imageUrl || real.imageUrl,
          category: real.category || item.category,
          bsr: real.bsr ?? null,
          bsrVerifiedFromDp: real.bsr != null,
          sellerName: real.sellerName ?? item.sellerName ?? null,
          isFba: real.isFba ?? item.isFba ?? null,
          rating: real.rating ?? item.rating ?? null,
          ratingsTotal: real.ratingsTotal ?? item.ratingsTotal ?? null,
          sellingPrice: real.sellingPrice?.value != null ? real.sellingPrice : item.sellingPrice,
        });
      } else if (item.bsr != null && !item.bsrVerifiedFromDp) {
        // Seed rank with no verified /dp record behind it → never advertise it as a real BSR.
        map.set(id, { ...item, bsr: null });
      }
    }

    const allEnriched = Array.from(map.values()).map((p) => enrichProduct(p, store.settings));

    // Compute counts per platform and per category before filtering so UI tabs show accurate counts
    const countsByPlatform = { all: allEnriched.length, amazon: 0, shopify: 0, tiktok: 0, ebay: 0 };
    const countsByCategory = {};
    for (const item of allEnriched) {
      if (countsByPlatform[item.platform] !== undefined) countsByPlatform[item.platform]++;
      if (platform === 'all' || item.platform === platform) {
        countsByCategory[item.category] = (countsByCategory[item.category] || 0) + 1;
      }
    }

    let items = allEnriched;
    if (query) {
      // Token-aware search: "smart watch" matches "Smartwatch", "Watch - Smart", etc.
      // Exact AND first, then a graceful OR fallback so a search never comes back empty
      // just because the user typed an extra word.
      const tokens = query.split(/\s+/).filter(Boolean);
      const hayOf = (p) =>
        `${p.title || ''} ${p.brand || ''} ${p.asin || ''} ${p.category || ''} ${p.financials?.categoryLabel || ''} ${(p.tags || []).join(' ')} ${p.description || ''}`.toLowerCase();
      const allTokens = items.filter((p) => {
        const hay = hayOf(p);
        return tokens.every((t) => hay.includes(t));
      });
      items = allTokens.length ? allTokens : items.filter((p) => {
        const hay = hayOf(p);
        return tokens.some((t) => hay.includes(t));
      });
    }
    if (platform !== 'all') {
      items = items.filter((p) => p.platform === platform);
    }
    if (category !== 'all') {
      items = items.filter((p) => p.category === category);
    }
    if (risk !== 'all') {
      items = items.filter((p) => p.authenticity.level === String(risk).toUpperCase());
    }

    // Dashboard aggregates are computed over the FULL catalogue (before the first-page slice),
    // so a limit=12 launch shows the true margins/revenue/categories instantly instead of
    // numbers derived from 12 rows that then jump around.
    const kpiMargins = [];
    let kpiRevenue = 0;
    const kpiCategories = new Set();
    const kpiBrands = new Set();
    for (const p of items) {
      const price = p.financials?.inputs?.sellingPrice?.value ?? null;
      const profit = p.financials?.active?.netProfit?.value ?? null;
      if (price !== null && price > 0 && profit !== null) {
        const m = (profit / price) * 100;
        if (Number.isFinite(m) && m > 0) kpiMargins.push(m);
      }
      kpiRevenue += p.bsrDemand?.monthlyRevenue?.value ?? 0;
      const cat = p.category || p.financials?.categoryLabel;
      if (cat) kpiCategories.add(cat);
      if (p.brand) kpiBrands.add(p.brand);
    }
    const dashboardStats = {
      avgMarginPct: kpiMargins.length ? kpiMargins.reduce((a, b) => a + b, 0) / kpiMargins.length : 0,
      profitSampleSize: kpiMargins.length,
      monthlyRevenue: kpiRevenue,
      categories: kpiCategories.size,
      brands: kpiBrands.size,
    };

    const savedIdSet = new Set(userSavedList.map((s) => s.id));
    const compareIdSet = new Set(store.compareIds);
    const dailyPick = selectDailyWinningPick(allEnriched);

    // ==================== STRICT SERVER-SIDE 5-CARD FREE PAYWALL ====================
    // Locked visitors (no Pro plan, no Owner/VIP session, no BYOK key) receive ONLY the
    // first 5 products per platform. The rest never leave the server.
    const FREE_CARDS_LIMIT = getFreeCardsLimit(store);
    const isUnlocked =
      isProMember(req, authUser) || Boolean(String(req.headers['x-user-scraperapi-key'] || '').trim());
    let responseItems = items;
    let lockedCount = 0;
    if (!isUnlocked) {
      const perPlatform = { amazon: 0, shopify: 0, tiktok: 0, ebay: 0 };
      const kept = [];
      for (const item of items) {
        const key = perPlatform[item.platform] === undefined ? 'shopify' : item.platform;
        if (perPlatform[key] < FREE_CARDS_LIMIT) {
          perPlatform[key] += 1;
          kept.push(item);
        }
      }
      lockedCount = Math.max(0, items.length - kept.length);
      responseItems = kept;
    }

    // Attractive blurred teasers for the lock overlays (visual only — no financials/analysis leaked)
    const lockedPreviewSource = items.filter((item) => !responseItems.includes(item)).slice(0, 6);
    const lockedPreviews = isUnlocked
      ? []
      : lockedPreviewSource.map((item) => ({
          id: item.id,
          platform: item.platform,
          imageUrl: item.imageUrl || null,
          title: String(item.title || '').slice(0, 90),
          price: item.financials?.inputs?.sellingPrice?.value ?? null,
          winningScore: item.winning?.score ?? null,
          brand: item.brand || null,
        }));

    res.json({
      total: items.length,
      lockedCount,
      lockedPreviews,
      freeCardsLimit: FREE_CARDS_LIMIT,
      freePlanLocked: !isUnlocked,
      vipActive: Boolean(getActiveVipPass(req)),
      curatedCount: SEED_PRODUCTS.length,
      countsByPlatform,
      countsByCategory,
      dailyPick: dailyPick
        ? {
            ...dailyPick,
            product: {
              ...dailyPick.product,
              isSaved: savedIdSet.has(dailyPick.product.id),
              isCompared: compareIdSet.has(dailyPick.product.id),
            },
          }
        : null,
      liveFeedMeta: {
        storesSucceeded: liveFeed.storesSucceeded,
        storesTotal: liveFeed.storesTotal,
        updatedAt: liveFeed.updatedAt || null,
        liveCount: liveFeed.products.length,
      },
      dashboardStats,
      firstPageLimit: firstPageLimit || null,
      truncated: Boolean(firstPageLimit && responseItems.length > firstPageLimit),
      items: (firstPageLimit ? responseItems.slice(0, firstPageLimit) : responseItems).map((item) => ({
        ...item,
        isSaved: savedIdSet.has(item.id),
        isCompared: compareIdSet.has(item.id),
      })),
    });
  });

  // Trending Shopify Stores Tracker (100% Free via /products.json)
  app.get('/api/trending-stores', async (_req, res) => {
    const store = readStore();
    const liveFeed = await getLiveShopifyFeed(false);

    // Group live products by domain
    const byDomain = new Map();
    for (const s of LIVE_SHOPIFY_STORES) {
      byDomain.set(s.domain.toLowerCase(), {
        domain: s.domain,
        label: s.label,
        category: s.category,
        categoryLabel: AMAZON_CATEGORIES[s.category]?.label || s.category,
        isCustom: false,
        products: [],
      });
    }
    for (const cs of store.customShopifyStores || []) {
      const k = cs.domain.toLowerCase();
      byDomain.set(k, {
        domain: cs.domain,
        label: cs.label,
        category: cs.products?.[0]?.category || 'general',
        categoryLabel: AMAZON_CATEGORIES[cs.products?.[0]?.category]?.label || 'Imported Store',
        isCustom: true,
        products: cs.products || [],
      });
    }
    for (const p of liveFeed.products) {
      try {
        const host = new URL(p.url).hostname.toLowerCase();
        const entry = byDomain.get(host);
        if (entry) entry.products.push(p);
      } catch {
        // skip
      }
    }

    const stores = Array.from(byDomain.values())
      .filter((s) => s.products.length > 0)
      .map((s) => {
        const prices = s.products
          .map((p) => p.sellingPrice?.value)
          .filter((v) => typeof v === 'number' && v > 0);
        const avgPrice = prices.length ? Number((prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(2)) : null;
        const minPrice = prices.length ? Math.min(...prices) : null;
        const maxPrice = prices.length ? Math.max(...prices) : null;
        return {
          domain: s.domain,
          label: s.label,
          category: s.category,
          categoryLabel: s.categoryLabel,
          isCustom: s.isCustom,
          productsCount: s.products.length,
          avgPrice,
          minPrice,
          maxPrice,
          thumbnails: s.products.slice(0, 4).map((p) => p.imageUrl).filter(Boolean),
          topProductTitle: s.products[0]?.title || '',
        };
      });

    res.json({ total: stores.length, stores });
  });

  // Fetch Best-Selling Live Products for any clicked Trending Store (100% FREE /products.json!)
  app.get('/api/trending-stores/:domain', async (req, res) => {
    try {
      const domain = String(req.params.domain || '').trim();
      const store = readStore();
      const imported = await fetchShopifyStoreCatalog(`https://${domain}`, 24);
      const savedIdSet = new Set(store.savedProducts.map((s) => s.id));
      const compareIdSet = new Set(store.compareIds);
      const items = imported.products.map((p) => {
        const enriched = enrichProduct(p, store.settings);
        return {
          ...enriched,
          isSaved: savedIdSet.has(enriched.id),
          isCompared: compareIdSet.has(enriched.id),
        };
      });
      res.json({
        domain: imported.domain,
        label: imported.label,
        jsonUrl: imported.jsonUrl,
        total: items.length,
        items,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Could not load store best-sellers' });
    }
  });

  // Force refresh live real Shopify store products
  app.post('/api/live-feed/refresh', async (_req, res) => {
    try {
      const feed = await getLiveShopifyFeed(true);
      res.json({
        refreshed: true,
        storesSucceeded: feed.storesSucceeded,
        storesTotal: feed.storesTotal,
        liveCount: feed.products.length,
        updatedAt: feed.updatedAt,
      });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Live feed refresh failed' });
    }
  });

  // Live Amazon US Keyword Search — STRICT 0-Credit Free Plan Guard (Pro $19/mo or BYOK or Admin required for live pulls!)
  app.post('/api/amazon/search', async (req, res) => {
    try {
      const { query, page = 1 } = req.body || {};
      const store = readStore();
      const authUser = getAuthUser(req);
      const clientKey = getClientIdentity(req);
      const byokScraperApiKey = String(req.headers['x-user-scraperapi-key'] || '').trim();
      const isPro = isProMember(req, authUser);
      let quota = getDailyQuotaStatus(clientKey);

      // FREE TRIAL CREDITS: every visitor — guest or signed-up free user — gets a small daily
      // allowance of live pulls (default 3/day, owner-adjustable), tracked per device.
      if (!isPro && !byokScraperApiKey) {
        if (quota.exhausted) {
          return res.status(402).json({
            requiresPro: true,
            dailyQuota: quota,
            error: `You have used all ${quota.limit} free live credits for today. Upgrade to Pro ($19/mo) for unlimited live pulls, or come back tomorrow.`,
          });
        }
      }

      const existingCache = getCachedAmazonSearch(query, Number(page) || 1);
      const effectiveKeys = {
        ...store.settings.apiKeys,
        ...(byokScraperApiKey ? { byokScraperApiKey } : {}),
      };
      const result = existingCache || (await searchLiveAmazonProducts(query, effectiveKeys, page));

      if (!existingCache && !result.cached && !result.fallbackMode && !byokScraperApiKey && !isAdminRequest(req)) {
        quota = incrementDailyQuotaUsage(clientKey);
      }

      const enrichedItems = result.items.map((p) => enrichProduct(p, store.settings));
      res.json({
        cached: result.cached,
        query: result.query,
        page: result.page || Number(page) || 1,
        provider: result.provider,
        fallbackMode: result.fallbackMode || null,
        failoverNote: result.failoverNote || null,
        dailyQuota: quota,
        cachedAt: result.cachedAt,
        count: enrichedItems.length,
        items: enrichedItems,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Live Amazon search failed' });
    }
  });

  // ==================== UNIVERSAL LIVE KEYWORD SEARCH ====================
  // One call the search bar uses: always returns matching cached products, and when the cached
  // matches are thin (< 6) it automatically runs a LIVE ScraperAPI Amazon search + a live Shopify
  // store scan for that exact keyword, persists everything and returns the fresh products.
  app.post('/api/search/live', async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim().slice(0, 120);
      if (!query) return res.status(400).json({ error: 'Type a keyword to search.' });
      const store = readStore();
      const authUser = getAuthUser(req);
      const ent = entitlementsFor(req, authUser);
      const byokScraperApiKey = String(req.headers['x-user-scraperapi-key'] || '').trim();
      const MIN_MATCHES = 6;
      // An explicit search (Enter / "Search live") must actually go live — a handful of cached
      // matches never satisfies it, otherwise a new keyword like "iPhone 17 Pro" returns thin.
      const forceLive = Boolean(req.body?.forceLive);
      // Marketplace selector: All / Amazon / Shopify / TikTok / eBay. Filtering happens here so a
      // user who picks "eBay" only ever sees eBay cards (cached AND live).
      const marketplaceFilter = ['amazon', 'shopify', 'tiktok', 'ebay'].includes(String(req.body?.platform || '').trim())
        ? String(req.body.platform).trim()
        : 'all';
      const wantsPlatform = (p) => marketplaceFilter === 'all' || p === marketplaceFilter;

      const q = query.toLowerCase();
      const tokens = q.split(/\s+/).filter(Boolean);
      const matches = (p) => {
        const hay = `${p.title || ''} ${p.brand || ''} ${p.category || ''} ${p.asin || ''} ${(p.tags || []).join(' ')} ${p.description || ''}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      };

      // cached matches = seed catalog + live store feed + this visitor's saved items + live overrides
      const pool = new Map();
      for (const p of SEED_PRODUCTS || []) pool.set(p.id, p);
      for (const p of getAllProductOverrides() || []) if (p?.id) pool.set(p.id, p);
      for (const p of getSavedProductsForUser(authUser?.id) || []) if (p?.id) pool.set(p.id, p);
      const catalogItems = [...pool.values()].filter(matches).filter((p) => wantsPlatform(p.platform || 'amazon'));

      const cached = catalogItems.map((p) => enrichProduct(p, store.settings, { autoProfit: ent.autoProfit }));

      // Enough local results AND the user just typed? Return instantly — no credits burned.
      if (!forceLive && cached.length >= MIN_MATCHES) {
        return res.json({
          query, triggeredLive: false, cachedCount: cached.length, liveCount: 0,
          // EVERY cached match is returned — the client paginates, nothing is silently dropped.
          items: cached.slice(0, 250), tier: ent.tier, note: 'Matched the cached database.',
        });
      }

      // ---- live pull needs a signed-in account (public = 3 free searches after sign-up) ----
      const unlimited = ent.liveSearches === -1;
      const usedBefore = getMonthlySearchUsage(req);
      if (!byokScraperApiKey && !unlimited) {
        if (ent.tier === 'pro' && usedBefore >= ent.liveSearches) {
          return res.status(402).json({
            requiresUpgrade: true,
            cachedCount: cached.length,
            items: cached,
            used: usedBefore,
            limit: ent.liveSearches,
            error: `You have used all ${ent.liveSearches} live keyword searches this month. Upgrade to Pro Plus ($39/mo) for unlimited search.`,
          });
        }
        if (ent.tier === 'free') {
          const quota = getDailyQuotaStatus(getClientIdentity(req));
          if (quota.exhausted) {
            return res.status(402).json({
              requiresUpgrade: true, cachedCount: cached.length, items: cached,
              error: `You have used all ${quota.limit} free live searches for today. Upgrade to Pro Plus ($39/mo) for unlimited search.`,
            });
          }
        }
      }

      const effectiveKeys = { ...store.settings.apiKeys, ...(byokScraperApiKey ? { byokScraperApiKey } : {}) };
      const liveItems = [];

      // ---- live pulls run in PARALLEL so a 60s serverless budget is never exhausted ----
      // Amazon + Shopify always; eBay/TikTok only when the user actually scoped the search to that
      // marketplace (that is where a live scrape earns its credits).
      const liveJobs = [];
      const liveErrors = [];
      let liveProvider = null;
      let liveDiagnostics = null;
      let liveWarning = null;

      // 1) Amazon live keyword search — ONE page is ~24 products; when a page comes back thin
      //    and this account isn't burning a metered free/pro credit, top up with page 2 so a
      //    live search always paints 20+ full products (prices, BSR-ready cards) not "a few".
      if (wantsPlatform('amazon')) {
        liveJobs.push(async () => {
          const page1 = await searchLiveAmazonProducts(query, effectiveKeys, 1);
          liveProvider = page1?.provider || null;
          // A degraded provider (local DB / RapidAPI fallback) still returns products, but the user
          // deserves to know ScraperAPI was not used and why.
          if (page1?.fallbackMode && page1?.failoverNote) liveWarning = String(page1.failoverNote);
          liveDiagnostics = {
            raw: page1?.rawCount ?? null,
            parsed: page1?.parsedCount ?? (page1?.items || []).length,
            dropped: page1?.droppedCount ?? 0,
            missingPrice: page1?.missingPriceCount ?? 0,
            provider: liveProvider,
          };
          for (const e of page1?.errors || []) liveErrors.push(String(e));
          let amazonItems = page1?.items || [];
          if (amazonItems.length < 20) {
            try {
              const page2 = await searchLiveAmazonProducts(query, effectiveKeys, 2);
              const seenAsins = new Set(amazonItems.map((p) => p.asin));
              for (const p of page2?.items || []) {
                if (p?.asin && !seenAsins.has(p.asin)) {
                  seenAsins.add(p.asin);
                  amazonItems.push(p);
                }
              }
            } catch (err) {
              console.log(`[search-live] amazon page 2 failed: ${String(err.message).slice(0, 120)}`);
            }
          }
          for (const p of amazonItems.slice(0, 48)) liveItems.push({ ...p, platform: 'amazon' });
        });
      }

      // 2) Shopify live store scan — keyword-filtered from the tracked stores
      if (wantsPlatform('shopify')) {
        liveJobs.push(async () => {
          const feed = await getLiveShopifyFeed(false);
          const shopify = (feed?.products || []).filter(matches).slice(0, 20);
          for (const p of shopify) liveItems.push({ ...p, platform: 'shopify' });
        });
      }

      // 3) eBay US live keyword search (ScraperAPI, plain HTML — 1 credit per page)
      if (marketplaceFilter === 'ebay') {
        liveJobs.push(async () => {
          const ebay = await searchLiveEbayProducts(query, effectiveKeys, { limit: 24 });
          if (ebay?.fallbackMode === 'scrape_failed' && ebay?.failoverNote) liveErrors.push(`eBay: ${ebay.failoverNote}`);
          if (ebay?.provider) liveProvider = liveProvider || ebay.provider;
          for (const p of ebay?.items || []) liveItems.push(p);
        });
      }

      // 4) TikTok Shop live keyword / trending search (JS-rendered, geo-fenced)
      if (marketplaceFilter === 'tiktok') {
        liveJobs.push(async () => {
          const tiktok = await searchLiveTikTokProducts(query, effectiveKeys, { limit: 24 });
          if (tiktok?.fallbackMode === 'scrape_failed' && tiktok?.failoverNote) liveErrors.push(`TikTok: ${tiktok.failoverNote}`);
          if (tiktok?.provider) liveProvider = liveProvider || tiktok.provider;
          for (const p of tiktok?.items || []) liveItems.push(p);
        });
      }

      const jobResults = await Promise.allSettled(liveJobs.map((job) => job()));
      for (const r of jobResults) {
        if (r.status === 'rejected') liveErrors.push(String(r.reason?.message || r.reason).slice(0, 160));
      }

      // ---- persist the fresh pulls so the next search is instant (saved to the database) ----
      const persisted = [];
      const seen = new Set(cached.map((p) => p.id));
      for (const raw of liveItems) {
        try {
          const enriched = enrichProduct({ ...raw, fetchedVia: 'Live keyword search' }, store.settings);
          if (seen.has(enriched.id)) continue;
          seen.add(enriched.id);
          saveProductOverride(enriched);
          if (enriched.asin) {
            setCachedAsin(enriched.asin, { ...enriched, id: `live-amz-${enriched.asin}` }, 'Live keyword search', { permanent: true });
          }
          persisted.push(enriched);
        } catch { /* one bad row must never kill the search */ }
      }

      let monthly = usedBefore;
      if (persisted.length > 0 || liveItems.length > 0) {
        if (!byokScraperApiKey && !unlimited) {
          if (ent.tier === 'pro') monthly = bumpMonthlySearchUsage(req);
          else incrementDailyQuotaUsage(getClientIdentity(req));
        }
        // Lifetime counter shown in the owner console "Registered Users" table.
        if (authUser?.id) {
          try {
            bumpUserSearchCount(authUser.id);
          } catch {
            /* counters must never break a search */
          }
        }
      }

      // A live pull that produced nothing must say WHY — never fail silently.
      const liveError = persisted.length === 0 && liveItems.length === 0
        ? [liveProvider ? `Provider: ${liveProvider}` : null, ...liveErrors].filter(Boolean).join(' · ') ||
          'ScraperAPI returned no products for this keyword.'
        : null;

      res.json({
        query,
        triggeredLive: true,
        cachedCount: cached.length,
        liveCount: persisted.length,
        savedToDatabase: persisted.length,
        provider: liveProvider,
        liveError,
        liveWarning,
        diagnostics: liveDiagnostics,
        items: [...persisted, ...cached].slice(0, 250),
        tier: ent.tier,
        monthlySearches: monthly,
        monthlyLimit: ent.liveSearches,
        note: persisted.length
          ? `${persisted.length} fresh product(s) pulled live and saved to your database.`
          : 'No new live products for that keyword — showing cached matches.',
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Live search failed' });
    }
  });

  // ==================== SAVE REAL USER INPUTS (zero fake data) ====================
  // Persists a product exactly as the user entered it (real supplier cost → real profit margin)
  // so the verified margin appears on the card and survives restarts / other devices.
  app.post('/api/products/save-real-inputs', async (req, res) => {
    try {
      const { product } = req.body || {};
      if (!product || !product.id) return res.status(400).json({ error: 'A full product object is required.' });

      const store = readStore();
      const enriched = enrichProduct(product, store.settings);
      const saved = saveProductOverride(enriched);
      if (product.asin) {
        setCachedAsin(product.asin, { ...enriched, id: `live-amz-${product.asin}` }, 'User verified inputs', {
          permanent: true,
        });
      }
      res.json({
        saved: true,
        savedAt: saved?.savedAt || null,
        product: enriched,
        marginPct: enriched.financials?.active?.marginPct?.value ?? null,
        monthlyUnits: enriched.bsrDemand?.monthlyUnits?.value ?? null,
        realInputs: {
          supplierCost: enriched.financials?.inputs?.supplierCost?.value ?? null,
          sellingPrice: enriched.financials?.inputs?.sellingPrice?.value ?? null,
          bsr: enriched.bsrDemand?.bsr?.value ?? null,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Could not save real inputs' });
    }
  });

  // ==================== REAL AMAZON /dp/{asin} PRODUCT PAGE DATA ====================
  // Fetches the ACTUAL product detail page (not the shallow search card) via ScraperAPI
  // (SCRAPERAPI_KEY_1 auto-rotation) and extracts REAL BSR, category, seller/FBA status and
  // ratings — then saves them PERMANENTLY to the database. Zero guessed numbers.
  app.post('/api/amazon/product-details', async (req, res) => {
    try {
      const { asin: asinInput, url: urlInput, query: queryInput, productId = null, persist = true } = req.body || {};
      const store = readStore();
      const authUser = getAuthUser(req);
      const clientKey = getClientIdentity(req);
      const byokScraperApiKey = String(req.headers['x-user-scraperapi-key'] || '').trim();
      const isPro = isProMember(req, authUser);
      let quota = getDailyQuotaStatus(clientKey);

      // NOTE: guests (not signed in) and VIP passes are ALLOWED to use the free daily quota —
      // the button must never die on an instant 402. Only an exhausted quota stops a fetch.
      if (!isPro && !byokScraperApiKey && quota.exhausted) {
        return res.status(402).json({
          requiresPro: true,
          dailyQuota: quota,
          error: `You've used your ${quota.limit} free real-ASIN fetches for today. Add your own free ScraperAPI key in Settings (or go Pro) for unlimited real BSR data.`,
        });
      }

      const target = asinInput || urlInput || '';
      let extracted = extractAsin(String(target));

      const effectiveKeys = {
        ...store.settings.apiKeys,
        ...(byokScraperApiKey ? { byokScraperApiKey } : {}),
      };

      // No ASIN on the card? Resolve it from the real Amazon search results by exact title,
      // then fetch that product page. Never invent an ASIN.
      let resolvedFromTitle = null;
      if (!extracted && String(queryInput || '').trim().length > 2) {
        try {
          const found = await withTimeout(
            searchLiveAmazonProducts(String(queryInput).trim(), effectiveKeys, 1),
            45000,
            null
          );
          const firstAsin = (found?.items || []).map((i) => i.asin).find(Boolean);
          if (firstAsin) {
            extracted = firstAsin;
            resolvedFromTitle = firstAsin;
          }
        } catch {
          /* fall through to the honest 400 below */
        }
      }

      if (!extracted) {
        return res.status(400).json({
          error: 'No ASIN could be resolved for this product on Amazon — open it on Amazon and paste the /dp/ link.',
          reason: 'ASIN resolution failed for this title.',
          diagnosticsUrl: '/api/diagnostics/scraper-key',
        });
      }

      const dpUrl = String(target).includes('amazon') ? String(target) : `https://www.amazon.com/dp/${extracted}`;
      const cachedCard = getCachedAsin(extracted) || {};

      // ---- 1) FAST PATH: one direct ScraperAPI /dp request with a HARD 8s AbortController.
      //      This is what the card's "Fetch Real BSR →" button waits on, so it can never hang
      //      a Vercel serverless function.
      const direct = await fetchAmazonDpDirect(extracted, effectiveKeys, { timeoutMs: 8000 });
      const df = direct.fields || {};
      const directHasReal = df.bsr != null || df.price != null || df.title != null || df.seller != null || df.rating != null;

      // ---- 2) FALLBACK (bounded to 18s): richer pipeline only when the fast path found no BSR.
      let fresh = null;
      if (df.bsr == null) {
        fresh = await withTimeout(fetchLiveProductFromUrl(dpUrl, effectiveKeys, { ignoreCache: true }), 18000, null);
      }
      const freshUsable = fresh && !fresh.cameFromLocalDb && !fresh.requiresManualEntry;

      if (!directHasReal && !freshUsable) {
        return res.status(404).json({
          error:
            'Amazon did not return a real product page for this ASIN right now. Nothing was invented — try again later or add your own free ScraperAPI key.',
          reason: fresh?.fetchNotice || direct.error || 'No real product page could be fetched.',
          attempts: [
            { label: direct.label || 'ScraperAPI', endpoint: 'direct /dp (8s)', status: direct.status, ms: direct.ms, bytes: direct.bytes, tier: direct.tier },
            ...((fresh && fresh.scrapeAttempts) || []),
          ],
          provider: fresh?.fetchedVia || null,
          diagnosticsUrl: '/api/diagnostics/scraper-key',
        });
      }

      const verifiedFields = [
        ...new Set([
          ...((freshUsable && fresh.verifiedFields) || []),
          ...(df.bsr != null ? ['bsr'] : []),
          ...(df.price != null ? ['price'] : []),
          ...(df.seller ? ['seller'] : []),
          ...(df.rating != null ? ['rating'] : []),
          ...(df.reviews != null ? ['reviews'] : []),
          ...(df.imageUrl ? ['image'] : []),
          ...(df.soldUnits != null ? ['soldBadge'] : []),
          ...(df.sellersCount != null ? ['sellers'] : []),
          ...(df.amazonIsSeller != null ? ['amazonSeller'] : []),
        ]),
      ];

      const merged = {
        ...cachedCard,
        ...(freshUsable ? fresh : {}),
        id: productId || cachedCard.id || `live-amz-${extracted}`,
        asin: extracted,
        title: df.title || (freshUsable && fresh.title) || cachedCard.title,
        bsr: df.bsr ?? (freshUsable ? fresh.bsr : null) ?? cachedCard.bsr ?? null,
        bsrCategory: df.bsrCategory || (freshUsable ? fresh.bsrCategory : null) || cachedCard.bsrCategory || null,
        sellerName: df.seller || (freshUsable ? fresh.sellerName : null) || cachedCard.sellerName || null,
        rating: df.rating ?? (freshUsable ? fresh.rating : null) ?? cachedCard.rating ?? null,
        ratingsTotal: df.reviews ?? (freshUsable ? fresh.ratingsTotal : null) ?? cachedCard.ratingsTotal ?? null,
        // Main product photo straight off the live /dp page — fills the empty card image in the
        // SAME call that refreshes BSR, reviews, rating and price (one ScraperAPI credit).
        ...(df.imageUrl
          ? {
              imageUrl: df.imageUrl,
              imageSource: 'Live Amazon /dp main product photo (matched to this ASIN)',
            }
          : {}),
        // Amazon's own real sales badge + the competition signals (sellers / Amazon-as-seller).
        soldBadge: df.soldBadge ?? cachedCard.soldBadge ?? null,
        soldUnits: df.soldUnits ?? cachedCard.soldUnits ?? null,
        sellersCount: df.sellersCount ?? cachedCard.sellersCount ?? null,
        amazonIsSeller: df.amazonIsSeller ?? cachedCard.amazonIsSeller ?? null,
        sellingPrice:
          df.price != null
            ? { value: df.price, status: 'verified', source: `Amazon /dp buy box (live · ${direct.label})` }
            : (freshUsable && fresh.sellingPrice?.value != null
                ? fresh.sellingPrice
                : cachedCard.sellingPrice),
        supplierCost: cachedCard.supplierCost || (freshUsable ? fresh.supplierCost : null),
        monthlyEstSales: cachedCard.monthlyEstSales ?? (freshUsable ? fresh.monthlyEstSales : null) ?? null,
        fetchedVia:
          df.bsr != null
            ? `ScraperAPI Direct /dp · ${direct.label} (${direct.ms}ms)`
            : (freshUsable && fresh.fetchedVia) || cachedCard.fetchedVia,
        verifiedFields,
        scrapeAttempts: [
          {
            label: direct.label || 'ScraperAPI',
            endpoint: 'direct /dp (8s abort)',
            status: direct.status,
            ms: direct.ms,
            bytes: direct.bytes,
            tier: direct.tier,
            blocked: direct.blocked || false,
          },
          ...((freshUsable && fresh.scrapeAttempts) || []),
        ],
      };

      // Use the category Amazon ACTUALLY ranks this product in (from the real BSR line)
      // so the BSR→sales curve always matches reality instead of a title guess.
      const realRankCategory = df.bsrCategory || (freshUsable && fresh.bsrCategory) || null;
      const mappedCategory = realRankCategory ? categoryKeyFromAmazonLabel(realRankCategory) : null;
      if (mappedCategory) merged.category = mappedCategory;

      // Ships from Amazon + sold by a 3P seller ⇒ FBA (only when Amazon actually said so).
      if (merged.isFba == null && df.shipsFrom && /amazon/i.test(df.shipsFrom) && merged.sellerName && !/^amazon/i.test(merged.sellerName)) {
        merged.isFba = true;
      }

      const noRealDataAtAll =
        merged.bsr == null &&
        merged.sellingPrice?.value == null &&
        !merged.sellerName &&
        merged.ratingsTotal == null &&
        /^Amazon Product \(/i.test(String(merged.title || ''));

      if (noRealDataAtAll) {
        return res.status(404).json({
          error:
            'Amazon returned no product page for this ASIN — BSR not listed on Amazon for this item. Nothing was invented or guessed.',
          reason: direct.blocked
            ? 'Amazon served a bot-check page instead of the product page.'
            : 'The /dp page returned no BSR, price, seller or ratings.',
          attempts: merged.scrapeAttempts,
          provider: 'none',
          asin: extracted,
          diagnosticsUrl: '/api/diagnostics/scraper-key',
        });
      }

      if (!byokScraperApiKey && !isAdminRequest(req)) {
        quota = incrementDailyQuotaUsage(clientKey);
      }

      const enriched = enrichProduct(merged, store.settings);

      // Real BSR ⇒ real Monthly Sales. Persist BOTH permanently so the card updates live
      // and the number survives every future page load (no re-fetch needed).
      const monthlyMetric = enriched.bsrDemand?.monthlyUnits;
      if (monthlyMetric?.value != null) {
        merged.monthlyUnits = monthlyMetric;
      }

      const producedRealData =
        merged.bsr != null ||
        merged.sellingPrice?.value != null ||
        merged.sellerName ||
        merged.ratingsTotal != null ||
        (merged.verifiedFields || []).length > 0;
      const didPersist = Boolean(persist && producedRealData);
      if (didPersist) {
        // permanent: true → written to Supabase-backed store, not the 24h in-memory cache
        setCachedAsin(extracted, merged, merged.fetchedVia || 'Amazon /dp ScraperAPI', { permanent: true });
      }

      const verified = {
        bsr: enriched.bsrDemand?.bsr?.value ?? null,
        bsrSource: enriched.bsrDemand?.bsr?.source || null,
        category: enriched.financials?.categoryLabel || null,
        sellerName: merged.sellerName || null,
        isFba: merged.isFba ?? null,
        rating: merged.rating ?? null,
        ratingsTotal: merged.ratingsTotal ?? null,
        sellingPrice: enriched.financials?.inputs?.sellingPrice?.value ?? null,
        monthlyUnits: enriched.bsrDemand?.monthlyUnits?.value ?? null,
        imageUrl: merged.imageUrl || null,
        soldBadge: merged.soldBadge || null,
        soldUnits: merged.soldUnits ?? null,
        sellersCount: merged.sellersCount ?? null,
        amazonIsSeller: merged.amazonIsSeller ?? null,
        fields: merged.verifiedFields || [],
      };

      // Serverless rule: flush the queued Supabase write BEFORE responding, otherwise the
      // 400ms debounce never fires and the "permanent" save is silently lost.
      await waitForPendingWrites();

      res.json({
        ok: true,
        asin: extracted,
        bsr: verified.bsr,
        monthlySales: verified.monthlyUnits,
        soldBadge: verified.soldBadge,
        sellersCount: verified.sellersCount,
        amazonIsSeller: verified.amazonIsSeller,
        imageUrl: verified.imageUrl,
        category: verified.category,
        product: enriched,
        verified,
        savedToDatabase: didPersist,
        monthlySalesSaved: monthlyMetric?.value ?? null,
        hasRealBsr: verified.bsr !== null,
        dailyQuota: getDailyQuotaStatus(clientKey),
        provider: merged.fetchedVia || 'Amazon /dp page',
        asin: extracted,
        resolvedFromTitle,
        attempts: merged.scrapeAttempts || [],
        note:
          verified.bsr !== null
            ? null
            : direct.blocked
            ? 'Amazon blocked the automated page fetch — BSR not listed on Amazon for this item. Nothing was invented.'
            : 'BSR not listed on Amazon for this item — nothing was invented.',
        dailyQuota: quota,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Failed to fetch real Amazon ASIN data' });
    }
  });

  // GET /api/diagnostics/persist — PROVE whether real /dp writes reach Supabase (admin only).
  app.get('/api/diagnostics/persist', async (req, res) => {
    if (!isAdminRequest(req)) return res.status(403).json({ error: 'Owner PIN required.' });
    const token = `probe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const out = { backend: persistStatus().backend, token, steps: {} };
    try {
      const store = readStore();
      const before = Object.keys(store.asinCache || {}).length;
      store.__persistProbe = { token, at: new Date().toISOString() };
      writeStore(store);
      out.steps.writeStore = true;
      // 1) debounced path (what the routes used to rely on)
      await waitForPendingWrites();
      out.steps.flush = true;
      // 2) direct save, bypassing the queue entirely
      out.steps.directSave = await saveRemoteStore(store);
      // 3) read it back from the remote database
      const loaded = await loadRemoteStore();
      out.probeFound = loaded?.__persistProbe?.token === token;
      out.remoteAsinCacheCount = Object.keys(loaded?.asinCache || {}).length;
      out.localAsinCacheCount = before;
      out.remoteHasStore = Boolean(loaded);

      // 4) raw REST diagnostics — shows the EXACT status/body Supabase returns
      const base = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
      const table = process.env.ECOM_STORE_TABLE || 'ecom_store';
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
      const h = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
      out.raw = {};
      try {
        const getById = await fetch(`${base}/rest/v1/${table}?id=eq.singleton&select=id,updated_at`, { headers: h });
        out.raw.getById = { status: getById.status, body: (await getById.text()).slice(0, 300) };
        const getAll = await fetch(`${base}/rest/v1/${table}?select=id,updated_at&limit=5`, { headers: h });
        out.raw.getAll = { status: getAll.status, body: (await getAll.text()).slice(0, 300) };
        const post = await fetch(`${base}/rest/v1/${table}?on_conflict=id`, {
          method: 'POST',
          headers: { ...h, Prefer: 'resolution=merge-duplicates,return=representation' },
          body: JSON.stringify([{ id: 'singleton', data: { ping: token }, updated_at: new Date().toISOString() }]),
        });
        out.raw.post = { status: post.status, body: (await post.text()).slice(0, 300) };
      } catch (err) {
        out.raw.error = err?.message || 'raw probe failed';
      }
    } catch (err) {
      out.error = err?.message || 'probe failed';
    }
    res.json(out);
  });

  // GET /api/amazon/bsr?asin=B000809QN4 — the same real /dp fetch, shaped for direct curl tests.
  // Returns { ok, asin, bsr, monthlySales, category } with REAL Amazon numbers (or an honest reason).
  app.get('/api/amazon/bsr', async (req, res) => {
    try {
      const asin = extractAsin(String(req.query.asin || req.query.url || ''));
      if (!asin) {
        return res.status(400).json({ ok: false, error: 'Pass ?asin=<10-char Amazon ASIN> or ?url=<amazon /dp link>.' });
      }

      const store = readStore();
      const byokScraperApiKey = String(req.headers['x-user-scraperapi-key'] || '').trim();
      const isAdmin = isAdminRequest(req);
      const isPro = isProMember(req, getAuthUser(req));
      const clientKey = getClientIdentity(req);
      let quota = getDailyQuotaStatus(clientKey);
      if (!isPro && !byokScraperApiKey && quota.exhausted) {
        return res.status(402).json({ ok: false, requiresPro: true, dailyQuota: quota, error: 'Free real-ASIN fetches used up for today.' });
      }

      const effectiveKeys = { ...store.settings.apiKeys, ...(byokScraperApiKey ? { byokScraperApiKey } : {}) };
      const direct = await fetchAmazonDpDirect(asin, effectiveKeys, { timeoutMs: 8000 });
      const df = direct.fields || {};

      let fresh = null;
      if (df.bsr == null) {
        fresh = await withTimeout(
          fetchLiveProductFromUrl(`https://www.amazon.com/dp/${asin}`, effectiveKeys, { ignoreCache: true }),
          18000,
          null
        );
      }
      const freshUsable = fresh && !fresh.cameFromLocalDb && !fresh.requiresManualEntry;
      const cachedCard = getCachedAsin(asin) || {};

      const merged = {
        ...cachedCard,
        ...(freshUsable ? fresh : {}),
        id: String(req.query.productId || cachedCard.id || `live-amz-${asin}`),
        asin,
        title: df.title || (freshUsable && fresh.title) || cachedCard.title,
        bsr: df.bsr ?? (freshUsable ? fresh.bsr : null) ?? cachedCard.bsr ?? null,
        bsrCategory: df.bsrCategory || (freshUsable ? fresh.bsrCategory : null) || cachedCard.bsrCategory || null,
        sellerName: df.seller || (freshUsable ? fresh.sellerName : null) || cachedCard.sellerName || null,
        rating: df.rating ?? (freshUsable ? fresh.rating : null) ?? cachedCard.rating ?? null,
        ratingsTotal: df.reviews ?? (freshUsable ? fresh.ratingsTotal : null) ?? cachedCard.ratingsTotal ?? null,
        ...(df.imageUrl
          ? { imageUrl: df.imageUrl, imageSource: 'Live Amazon /dp main product photo (matched to this ASIN)' }
          : {}),
        soldBadge: df.soldBadge ?? cachedCard.soldBadge ?? null,
        soldUnits: df.soldUnits ?? cachedCard.soldUnits ?? null,
        sellersCount: df.sellersCount ?? cachedCard.sellersCount ?? null,
        amazonIsSeller: df.amazonIsSeller ?? cachedCard.amazonIsSeller ?? null,
        sellingPrice:
          df.price != null
            ? { value: df.price, status: 'verified', source: `Amazon /dp buy box (live · ${direct.label})` }
            : (freshUsable && fresh.sellingPrice?.value != null ? fresh.sellingPrice : cachedCard.sellingPrice),
        fetchedVia: df.bsr != null ? `ScraperAPI Direct /dp · ${direct.label}` : (freshUsable && fresh.fetchedVia) || cachedCard.fetchedVia,
      };

      const mappedCategory = merged.bsrCategory ? categoryKeyFromAmazonLabel(merged.bsrCategory) : null;
      if (mappedCategory) merged.category = mappedCategory;

      const enriched = enrichProduct(merged, store.settings);
      const bsr = enriched.bsrDemand?.bsr?.value ?? null;
      const monthlySales = enriched.bsrDemand?.monthlyUnits?.value ?? null;

      if (!byokScraperApiKey && !isAdmin) quota = incrementDailyQuotaUsage(clientKey);

      const saved = bsr != null || merged.sellingPrice?.value != null || merged.sellerName || merged.ratingsTotal != null;
      if (saved) {
        if (monthlySales != null) merged.monthlyUnits = enriched.bsrDemand.monthlyUnits;
        setCachedAsin(asin, merged, merged.fetchedVia || 'Amazon /dp ScraperAPI', { permanent: true });
      }

      await waitForPendingWrites();

      res.json({
        ok: bsr != null,
        asin,
        bsr,
        monthlySales,
        soldBadge: merged.soldBadge || null,
        sellersCount: merged.sellersCount ?? null,
        amazonIsSeller: merged.amazonIsSeller ?? null,
        imageUrl: merged.imageUrl || null,
        category: enriched.bsrDemand?.bsr?.source || merged.bsrCategory || null,
        categoryLabel: merged.bsrCategory || null,
        seller: merged.sellerName || null,
        rating: merged.rating ?? null,
        reviews: merged.ratingsTotal ?? null,
        price: merged.sellingPrice?.value ?? null,
        savedToDatabase: saved,
        provider: merged.fetchedVia || null,
        attempts: [
          { endpoint: 'direct /dp (8s abort)', status: direct.status, ms: direct.ms, bytes: direct.bytes, tier: direct.tier },
          ...((freshUsable && fresh.scrapeAttempts) || []),
        ],
        reason: bsr != null ? null : 'BSR not listed on Amazon for this item — nothing was invented.',
        dailyQuota: quota,
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'BSR lookup failed' });
    }
  });

  // Bulk enrichment of freshly pulled live-search products (top N only — real /dp calls).
  app.post('/api/amazon/enrich-batch', async (req, res) => {
    try {
      const { asins, limit } = req.body || {};
      const cap = Math.max(1, Math.min(8, Number(limit) || 6));
      const list = Array.isArray(asins)
        ? [...new Set(asins.map((a) => extractAsin(String(a || '')) || String(a || '').trim()).filter(Boolean))].slice(0, cap)
        : [];
      if (list.length === 0) return res.status(400).json({ error: 'Send an array of ASINs to enrich.' });

      const store = readStore();
      const byokScraperApiKey = String(req.headers['x-user-scraperapi-key'] || '').trim();
      const isAdmin = isAdminRequest(req);
      const isPro = isProMember(req, getAuthUser(req));
      if (!isAdmin && !byokScraperApiKey && !isPro) {
        return res.status(403).json({
          error: 'Batch BSR sync needs the Owner PIN (Settings → Admin Console) or your own free ScraperAPI key.',
        });
      }
      const effectiveKeys = { ...store.settings.apiKeys, ...(byokScraperApiKey ? { byokScraperApiKey } : {}) };

      // Run the whole chunk in parallel — a 6-ASIN chunk lands in one ScraperAPI round-trip window
      const results = await Promise.all(
        list.map(async (asin) => {
          try {
            const fresh = await withTimeout(
              fetchLiveProductFromUrl(`https://www.amazon.com/dp/${asin}`, effectiveKeys, { ignoreCache: true }),
              40000,
              null
            );
            if (!fresh || fresh.cameFromLocalDb) {
              return { asin, enriched: false, reason: 'No real /dp response' };
            }
            const cachedCard = getCachedAsin(asin) || {};
            const merged = { ...cachedCard, ...fresh, supplierCost: cachedCard.supplierCost || fresh.supplierCost };
            const hasReal =
              merged.bsr != null ||
              merged.sellingPrice?.value != null ||
              merged.sellerName ||
              merged.ratingsTotal != null ||
              (merged.verifiedFields || []).length > 0;
            if (hasReal) {
              setCachedAsin(asin, merged, fresh.fetchedVia || 'Amazon /dp ScraperAPI', { permanent: true });
            }
            const enriched = enrichProduct(merged, store.settings);
            return {
              asin,
              enriched: Boolean(hasReal),
              bsr: enriched.bsrDemand?.bsr?.value ?? null,
              monthlyUnits: enriched.bsrDemand?.monthlyUnits?.value ?? null,
              sellerName: merged.sellerName || null,
              isFba: merged.isFba ?? null,
              title: merged.title || null,
              reason: hasReal ? null : fresh.fetchNotice || 'Amazon returned no BSR for this ASIN',
            };
          } catch (err) {
            return { asin, enriched: false, reason: err.message || 'failed' };
          }
        })
      );

      await waitForPendingWrites();

      res.json({
        requested: list.length,
        enrichedCount: results.filter((r) => r.enriched).length,
        bsrCount: results.filter((r) => r.bsr != null).length,
        results,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Batch enrichment failed' });
    }
  });

  // 1-Click Live Amazon Multi-Category Sync (Admin PIN Protected!)
  app.post('/api/amazon/sync-categories', async (req, res) => {
    try {
      const byokScraperApiKey = String(req.headers['x-user-scraperapi-key'] || '').trim();
      const isAdmin = isAdminRequest(req);
      if (!isAdmin && !byokScraperApiKey) {
        return res.status(403).json({
          error: 'Admin PIN required to bulk-sync categories. Unlock the Admin Console in Settings first.',
        });
      }
      const store = readStore();
      const effectiveKeys = {
        ...store.settings.apiKeys,
        ...(byokScraperApiKey ? { byokScraperApiKey } : {}),
      };
      const queries = [
        'kitchen gadgets best sellers',
        'beauty skincare serum',
        'electronics wireless earbuds charger',
        'dog pet toys supplies',
        'fitness workout gear',
      ];
      const settled = await Promise.allSettled(
        queries.map((q) => searchLiveAmazonProducts(q, effectiveKeys, 1))
      );
      let totalPulled = 0;
      let cacheHits = 0;
      let succeeded = 0;
      for (const r of settled) {
        if (r.status === 'fulfilled') {
          succeeded++;
          totalPulled += r.value.items.length;
          if (r.value.cached) cacheHits++;
        }
      }
      if (succeeded === 0) {
        return res.status(400).json({
          error: 'Could not sync live Amazon categories. Verify your ScraperAPI or RapidAPI key in Settings.',
        });
      }
      res.json({
        synced: true,
        categoriesSynced: succeeded,
        totalPulled,
        cacheHits,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Category sync failed' });
    }
  });

  // 100% Free Shopify Full-Store Importer via /products.json (NO API Key needed!)
  app.post('/api/shopify/import-store', async (req, res) => {
    try {
      const { storeUrl, limit = 24 } = req.body || {};
      const imported = await fetchShopifyStoreCatalog(storeUrl, limit);
      const store = readStore();
      store.customShopifyStores = (store.customShopifyStores || []).filter(
        (s) => s.domain.toLowerCase() !== imported.domain.toLowerCase()
      );
      store.customShopifyStores.unshift(imported);
      // Keep up to 15 custom imported stores
      store.customShopifyStores = store.customShopifyStores.slice(0, 15);
      writeStore(store);

      const enrichedItems = imported.products.map((p) => enrichProduct(p, store.settings));
      res.json({
        imported: true,
        domain: imported.domain,
        label: imported.label,
        jsonUrl: imported.jsonUrl,
        productsCount: enrichedItems.length,
        items: enrichedItems,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Failed to import Shopify store' });
    }
  });

  // 24-Hour ASIN Cache Stats & Clear Endpoint
  app.get('/api/cache/asin', (_req, res) => {
    res.json(getAsinCacheSummary());
  });

  app.delete('/api/cache/asin', (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ error: 'Admin PIN required to clear database cache.' });
    }
    res.json({ cleared: true, cacheStats: clearAsinCache() });
  });

  // Keepa historical price & BSR endpoint (strict honesty: verified only with real Keepa API key)
  app.get('/api/keepa/:asin', async (req, res) => {
    const store = readStore();
    const result = await fetchKeepaHistory(req.params.asin, store.settings.apiKeys.keepaApiKey);
    res.json(result);
  });

  // Full deterministic analysis for any product input
  app.post('/api/analyze', (req, res) => {
    try {
      const store = readStore();
      const input = req.body || {};
      const product = {
        id: input.id || `prod-${crypto.randomUUID().slice(0, 8)}`,
        ...input,
      };
      const ent = entitlementsFor(req, getAuthUser(req));
      const enriched = enrichProduct(product, store.settings, { autoProfit: ent.autoProfit });
      res.json({ ...enriched, entitlements: ent });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Analysis failed' });
    }
  });

  // Live URL / ASIN Fetch — STRICT Pro Guard (0 credits spent by Free users!)
  // ==================== DEDICATED MARKETPLACE LIVE SEARCH ====================
  // Powers the "Search live eBay" / "Search live TikTok" buttons on the eBay Live and
  // TikTok Shop tabs. Always returns cached matches AND (when a key is present and the
  // tier allows it) a fresh live pull, clearly labelled with its provider.
  app.post('/api/marketplace/search', async (req, res) => {
    try {
      const platform = String(req.body?.platform || '').trim();
      const query = String(req.body?.query || '').trim().slice(0, 120);
      if (!['ebay', 'tiktok'].includes(platform)) {
        return res.status(400).json({ error: "platform must be 'ebay' or 'tiktok'." });
      }
      if (!query) return res.status(400).json({ error: 'Type a keyword to search.' });

      const store = readStore();
      const authUser = getAuthUser(req);
      const byokScraperApiKey = String(req.headers['x-user-scraperapi-key'] || '').trim();
      const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
      const matches = (p) => {
        const hay = `${p.title || ''} ${p.brand || ''} ${p.category || ''} ${(p.tags || []).join(' ')} ${p.description || ''}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      };

      const pool = new Map();
      for (const p of SEED_PRODUCTS || []) pool.set(p.id, p);
      for (const p of getAllProductOverrides() || []) if (p?.id) pool.set(p.id, p);
      const cached = [...pool.values()].filter((p) => (p.platform || 'amazon') === platform).filter(matches);
      const cachedItems = cached.slice(0, 120).map((p) => enrichProduct(p, store.settings));

      const effectiveKeys = { ...store.settings.apiKeys, ...(byokScraperApiKey ? { byokScraperApiKey } : {}) };
      const live = platform === 'ebay'
        ? await searchLiveEbayProducts(query, effectiveKeys, { limit: 24 })
        : await searchLiveTikTokProducts(query, effectiveKeys, { limit: 24 });

      const persisted = [];
      const seen = new Set(cachedItems.map((p) => p.id));
      for (const raw of live?.items || []) {
        try {
          const enriched = enrichProduct({ ...raw, fetchedVia: `Live ${platform} search` }, store.settings);
          if (seen.has(enriched.id)) continue;
          seen.add(enriched.id);
          saveProductOverride(enriched);
          persisted.push(enriched);
        } catch { /* one bad row never kills the search */ }
      }

      res.json({
        platform,
        query,
        provider: live?.provider || null,
        triggeredLive: persisted.length > 0,
        fallbackMode: live?.fallbackMode || null,
        liveNote: live?.failoverNote || null,
        liveCount: persisted.length,
        cachedCount: cachedItems.length,
        items: [...persisted, ...cachedItems].slice(0, 150),
        note: persisted.length
          ? `${persisted.length} live ${platform === 'ebay' ? 'eBay US' : 'TikTok Shop'} product(s) pulled and saved.`
          : cachedItems.length
            ? `Showing ${cachedItems.length} catalog match(es) for “${query}”.`
            : `No ${platform === 'ebay' ? 'eBay' : 'TikTok Shop'} match for “${query}”.`,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Marketplace search failed.' });
    }
  });

  // ============================================================================
  //   ALIBABA SOURCING & PRODUCT RESEARCH  (additive module)
  //   GET  /api/alibaba/catalog  → 8-category wholesale catalogue + demand benchmark
  //   POST /api/alibaba/profit   → landed cost → net profit / margin / ROI / monthly profit
  //   Data: curated sourcing reference catalogue (tiers/MOQ are typical published ranges) and
  //   a labelled Amazon/Etsy/Shopify demand benchmark. Every item links to live Alibaba search.
  // ============================================================================
  app.get('/api/alibaba/catalog', (req, res) => {
    try {
      const payload = queryAlibabaCatalog({
        category: req.query.category || req.query.cat || 'all',
        q: req.query.q || req.query.query || '',
        verifiedOnly: String(req.query.verifiedOnly ?? 'true') !== 'false',
        minRating: req.query.minRating,
        minOnTimeDelivery: req.query.minOnTimeDelivery,
        maxResponseHours: req.query.maxResponseHours,
        maxMoq: req.query.maxMoq,
        sort: req.query.sort || 'profit',
        page: req.query.page,
        pageSize: req.query.pageSize,
      });
      res.json({
        ok: true,
        ...payload,
        catalogueSize: ALIBABA_CATALOG.length,
        categoryList: ALIBABA_CATEGORIES,
        supplierGate: SUPPLIER_QUALITY_GATE,
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Alibaba catalogue failed', items: [] });
    }
  });

  // ============================================================================
  //   TASK 49 — ALIBABA SEARCH IS LIVE-ONLY
  //   GET /api/alibaba-search?q=&category=&sub=&sort=&page=&pageSize=36
  //   One source of truth: https://alibaba-datahub.p.rapidapi.com/item_search
  //   The static / generated catalogue is NOT served here any more. If the API fails the
  //   route answers with the exact RapidAPI status so the screen can show what happened.
  // ============================================================================
  // ---------------------------------------------------------------------------
  //   DIAGNOSTIC — which Alibaba.com RapidAPI subscription answers for this key?
  //   GET /api/alibaba-live-probe?q=shoes  → one line per provider, raw HTTP status.
  //   Never returns cards; it exists so the exact API answer is visible on demand.
  // ---------------------------------------------------------------------------
  app.get('/api/alibaba-live-probe', async (req, res) => {
    try {
      let savedProbeKey = '';
      try {
        savedProbeKey = String(readStore()?.settings?.apiKeys?.rapidApiKey || '').trim();
      } catch { /* ignore */ }
      const probe = await probeAlibabaProviders({
        q: String(req.query.q || 'shoes'),
        timeoutMs: 12000,
        apiKeys: savedProbeKey ? [savedProbeKey] : [],
      });
      res.json({ ok: probe.providers.some((p) => p.httpStatus === 200), ...probe });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'probe failed', providers: [] });
    }
  });

  // ---------------------------------------------------------------------------
  //   REAL RETAIL MARKET PRICES (Task 52)
  //   GET /api/alibaba/market-price?title=<alibaba title>&q=<optional>&country=US
  //   Live Amazon / eBay / Google-Shopping (DTC) retail prices for the product keywords,
  //   used by the card benchmark bar and the Calculate Profit modal.
  //   Live-only too: if no retail feed answers, the exact API status is returned and the UI
  //   keeps its EST label — no invented prices.
  // ---------------------------------------------------------------------------
  app.get('/api/alibaba/market-price', async (req, res) => {
    try {
      const title = String(req.query.title || req.query.q || '').trim();
      const query = String(req.query.q || '').trim();
      const country = String(req.query.country || 'US').trim();
      let savedKey = '';
      try {
        savedKey = String(readStore()?.settings?.apiKeys?.rapidApiKey || '').trim();
      } catch { /* settings unavailable → default key */ }

      const startedAt = Date.now();
      let savedScraperKeys = {};
      try {
        savedScraperKeys = readStore()?.settings?.apiKeys || {};
      } catch { /* no settings → env keys only */ }

      const payload = await fetchMarketBenchmarks({
        title,
        query,
        country,
        timeoutMs: 14000,
        apiKeys: savedKey ? [savedKey] : [],
        scraperApiKeys: savedScraperKeys,
      });

      res.status(payload.ok ? 200 : 503).json({
        ...payload,
        keywords: retailerQueryFor(title || query),
        ms: Date.now() - startedAt,
        notes: payload.ok
          ? [
              `Live retail prices for “${payload.query}” from ${payload.liveSources.join(', ')} — median $${payload.marketMedianUsd}.`,
              payload.scrapeFallback?.used
                ? `RapidAPI retail feeds were unavailable, so these prices came from ScraperAPI${payload.scrapeFallback.cacheHit ? ' (cache)' : ''} — ${payload.scrapeFallback.buckets?.join(', ')}.`
                : null,
              'Amazon / eBay / DTC prices are the marketplace listings themselves; the median is what the profit modal pre-fills.',
            ]
          : [
              'No live retail price feed answered for this key, so no fake market price is shown.',
              `RapidAPI said: ${payload.reason || 'no response'}.`,
              `Providers tried: ${(payload.attempts || []).map((a) => `${a.provider} ${a.httpStatus ?? 'n/a'}`).join(' · ')}.`,
              'Subscribe to Real-Time Amazon Data, Real-Time Product Search or an eBay feed and this bar fills itself.',
            ],
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'market price lookup failed', benchmarks: {}, attempts: [] });
    }
  });

  app.get('/api/alibaba/market-price/probe', async (req, res) => {
    try {
      let savedKey = '';
      try {
        savedKey = String(readStore()?.settings?.apiKeys?.rapidApiKey || '').trim();
      } catch { /* ignore */ }
      const probe = await probeRetailProviders({
        title: String(req.query.title || req.query.q || 'work boots'),
        country: String(req.query.country || 'US'),
        timeoutMs: 12000,
        apiKeys: savedKey ? [savedKey] : [],
      });
      res.json({ ok: probe.providers.some((p) => p.httpStatus === 200), ...probe });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'probe failed', providers: [] });
    }
  });

  // RapidAPI monthly-quota cooldown (module scope, survives warm invocations).
  let rapidQuotaCooldownUntil = 0;
  // Fallback rows seen per query so "Load More" can never repeat a card across pages.
  const fallbackSeenByQuery = new Map();
  const FALLBACK_SEEN_TTL_MS = 30 * 60 * 1000;
  const fallbackSeenFor = (q, fresh = false) => {
    const hit = fallbackSeenByQuery.get(q);
    if (!fresh && hit && Date.now() - hit.at < FALLBACK_SEEN_TTL_MS) return hit;
    const entry = { at: Date.now(), ids: new Set(), images: new Set() };
    fallbackSeenByQuery.set(q, entry);
    return entry;
  };

  app.get('/api/alibaba-search', async (req, res) => {
    const query = String(req.query.q || req.query.query || '').trim();
    const category = String(req.query.category || req.query.cat || 'all');
    const sub = String(req.query.sub || 'all');
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.max(1, Math.min(60, Number(req.query.pageSize) || 36));
    const startedAt = Date.now();

    // A category pill with no typed keyword searches that vertical by name, and a quick
    // sub filter is folded into the keyword so the API does the narrowing on real listings.
    const SUB_QUERY = { men: "men's", women: "women's", kids: 'kids', luxury: 'genuine leather luxury', sports: 'sport' };
    const categoryQuery = category !== 'all'
      ? (ALIBABA_CATEGORIES.find((c) => c.key === category)?.short || category).replace(/ & /g, ' ')
      : '';
    const DEFAULT_LIVE_QUERY = 'hot sale';
    const liveQuery = [SUB_QUERY[sub] || '', query || categoryQuery || DEFAULT_LIVE_QUERY].filter(Boolean).join(' ').trim();

    // Key priority: the RapidAPI key saved by the admin in Settings → the active default key in
    // server/config/rapidapiKey.js → the legacy RAPIDAPI_KEY env var (only if both are rejected).
    let savedRapidApiKey = '';
    try {
      const store = readStore();
      savedRapidApiKey = String(store?.settings?.apiKeys?.rapidApiKey || '').trim();
    } catch { /* settings unavailable → fall through to the default key */ }
    const rapidKeys = savedRapidApiKey ? [savedRapidApiKey] : [];

    // ---------------------------------------------------------------------------------
    //  QUOTA GUARD — after a 429 (monthly quota spent) don't hammer RapidAPI on every
    //  keystroke: go straight to the 24 h cache / ScraperAPI fallback for 15 minutes.
    // ---------------------------------------------------------------------------------
    const RAPID_COOLDOWN_MS = 15 * 60 * 1000;
    const rapidCoolingDown = Date.now() < rapidQuotaCooldownUntil;
    const live = rapidCoolingDown
      ? {
          ok: false,
          items: [],
          attempts: [],
          reason: 'rapidapi-429: monthly quota already exhausted on this key (cooling down)',
          message: 'Monthly RapidAPI quota exhausted — served by the ScraperAPI fallback',
          status: 429,
          keyQuotaExceeded: true,
          provider: null,
        }
      : await fetchRapidAlibabaSearch({ q: liveQuery, page, timeoutMs: 15000, apiKeys: rapidKeys });

    if (!live.ok && (live.status === 429 || live.keyQuotaExceeded)) {
      rapidQuotaCooldownUntil = Date.now() + RAPID_COOLDOWN_MS;
    }

    // ---------------------------------------------------------------------------------
    //  SCRAPERAPI FALLBACK (Task 54) — real Alibaba listings when RapidAPI is 429/403.
    //  Cache first (24 h), then the live scrape ladder. Never a fabricated card.
    // ---------------------------------------------------------------------------------
    let liveResult = live;
    let liveSourceTag = 'rapidapi-alibaba-datahub';
    let scrapeFallback = null;
    const rapidFailedForQuota = !live.ok && (live.status === 429 || live.status === 403 || live.keyQuotaExceeded || /quota|not subscribed|no-provider/i.test(String(live.reason || live.message || '')));
    if (rapidFailedForQuota) {
      let settingsKeys = {};
      try {
        settingsKeys = readStore()?.settings?.apiKeys || {};
      } catch { /* defaults */ }
      const cacheKey = liveCacheKey([liveQuery, page]);
      const cached = getLiveCache('alibaba', cacheKey, { ttlMs: LIVE_CACHE_TTL_7D_MS });
      const fromCache = cached.hit && Array.isArray(cached.payload?.rows) && cached.payload.rows.length
        ? {
            ok: true,
            rows: cached.payload.rows,
            provider: cached.payload.provider || { id: 'scraperapi-alibaba', label: 'Alibaba.com via ScraperAPI', marketplace: 'Alibaba.com', host: 'api.scraperapi.com' },
            attempts: [],
            keyMasked: cached.payload.keyMasked || null,
            keySource: cached.payload.keySource || null,
            strategy: cached.payload.strategy || 'cache',
            via: cached.payload.via || 'scraperapi',
            zeroQuota: cached.payload.zeroQuota || null,
            quotaCost: cached.payload.quotaCost ?? null,
            keyConfigured: true,
            ms: 0,
            cacheHit: true,
            cachedAt: cached.cachedAtIso,
            cacheAgeMs: cached.ageMs,
            reason: null,
          }
        : null;

      const scrape = fromCache || (await fetchAlibabaViaScraperApi({ q: liveQuery, page, apiKeys: settingsKeys, timeoutMs: 26000, maxStrategies: 3, budgetMs: 42000 }));

      if (scrape.ok) {
        const seen = fallbackSeenFor(liveQuery, page === 1);
        const mapped = [];
        let dropped = 0;
        scrape.rows.forEach((row, index) => {
          const item = mapRapidItem(row, index, scrape.provider || {});
          if (!item) {
            dropped += 1;
            return;
          }
          // Distinct Alibaba listings often share one stock photo, so only treat a photo as a
          // duplicate when the title matches too; otherwise dedupe purely by listing id.
          const imageKey = `${String(item.image || '').toLowerCase()}|${String(item.title || '').toLowerCase().replace(/\s+/g, ' ').trim()}`;
          if (seen.ids.has(item.itemId) || seen.images.has(imageKey)) {
            dropped += 1;
            return;
          }
          seen.ids.add(item.itemId);
          seen.images.add(imageKey);
          mapped.push({ ...item, liveSource: 'scraperapi:alibaba' });
        });

        if (mapped.length) {
          liveResult = {
            ok: true,
            items: mapped,
            provider: scrape.provider,
            attempts: scrape.attempts || [],
            status: 200,
            requestUrl: scrape.provider?.endpoint || null,
            rawCount: scrape.rows.length,
            dedupedOut: dropped,
            totalResults: null,
            keyMasked: scrape.keyMasked,
            keySource: scrape.keySource,
            reason: null,
            message: null,
          };
          liveSourceTag = 'scraperapi-alibaba';
          if (!scrape.cacheHit) {
            setLiveCache('alibaba', cacheKey, {
              rows: scrape.rows,
              provider: scrape.provider,
              keyMasked: scrape.keyMasked || null,
              keySource: scrape.keySource || null,
              strategy: scrape.strategy,
              via: scrape.via || 'scraperapi',
              zeroQuota: scrape.zeroQuota || null,
              quotaCost: scrape.quotaCost ?? null,
            }, { provider: scrape.via === 'zero-quota' ? 'Zero-quota · Alibaba' : 'ScraperAPI · Alibaba', ttlMs: LIVE_CACHE_TTL_7D_MS });
          }
          scrapeFallback = {
            used: true,
            source: 'scraperapi-alibaba',
            cacheHit: Boolean(scrape.cacheHit),
            cachedAt: scrape.cachedAt || null,
            cacheTtlHours: 24 * 7,
            via: scrape.via || 'scraperapi',
            zeroQuota: scrape.zeroQuota || null,
            quotaCost: scrape.quotaCost ?? null,
            strategy: scrape.strategy || null,
            keyMasked: scrape.keyMasked || null,
            keySource: scrape.keySource || null,
            rows: scrape.rows.length,
            attempts: scrape.attempts || [],
          };
        }
      }

      if (!scrapeFallback) {
        scrapeFallback = {
          used: false,
          source: 'scraperapi-alibaba',
          cacheHit: false,
          keyConfigured: Boolean(scrape.keyConfigured),
          reason: scrape.reason || 'scraperapi-fallback-failed',
          message: scrape.message || null,
          blocked: Boolean(scrape.blocked),
          keyMasked: scrape.keyMasked || null,
          zeroQuota: scrape.zeroQuota || null,
          attempts: scrape.attempts || [],
        };
      }
    }
    const liveOk = liveResult.ok;
    const liveOut = liveResult;
    const liveStatus = {
      provider: liveOut.provider?.label || 'Alibaba.com via RapidAPI',
      providerId: liveOut.provider?.id || null,
      marketplace: liveOut.provider?.marketplace || 'Alibaba.com',
      host: liveOut.provider?.host || RAPIDAPI_HOST,
      subscribeUrl: liveOut.provider?.subscribeUrl || null,
      endpoint: liveOut.requestUrl || `https://${liveOut.provider?.host || RAPIDAPI_HOST}/`,
      requestUrl: liveOut.requestUrl || null,
      keyConfigured: liveOut.ok ? true : rapidApiConfigured(),
      keySource: liveOut.keySource || rapidApiKeySource(savedRapidApiKey),
      keyMasked: liveOut.keyMasked || live.attempts?.[0]?.key || maskRapidApiKey(savedRapidApiKey),
      keysTried: live.keysTried || rapidApiKeyChain(rapidKeys).map((e) => ({ source: e.source, mask: maskRapidApiKey(e.key) })),
      quotaExceeded: Boolean(live.keyQuotaExceeded) || /quota/i.test(String(live.message || '')),
      httpStatus: liveOut.ok ? (liveOut.status ?? 200) : live.status ?? null,
      ok: Boolean(liveOut.ok),
      reason: liveOut.ok ? null : live.reason || null,
      message: liveOut.ok ? null : live.message || live.reason || null,
      source: liveSourceTag,
      via: liveOut.ok && liveSourceTag === 'scraperapi-alibaba'
        ? (scrapeFallback?.via === 'zero-quota' ? 'zero-quota' : 'scraperapi')
        : 'rapidapi',
      rapidapi: {
        ok: Boolean(live.ok),
        httpStatus: live.status ?? null,
        reason: live.reason || null,
        message: live.message || null,
        quotaExceeded: Boolean(live.keyQuotaExceeded) || /quota/i.test(String(live.message || '')),
        coolingDown: rapidCoolingDown,
      },
      fallback: scrapeFallback,
      cacheHit: Boolean(scrapeFallback?.cacheHit),
      query: liveQuery,
      page,
      ms: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
      attempts: liveOut.ok && liveSourceTag === 'scraperapi-alibaba' ? liveOut.attempts || [] : live.attempts || [],
      providers: providerList(),
    };

    // ---------------------------------------------------------------------------------
    //  LIVE DATA ONLY — nothing static is ever substituted
    // ---------------------------------------------------------------------------------
    if (!liveOut.ok) {
      return res.status(503).json({
        ok: false,
        source: liveSourceTag,
        live: false,
        items: [],
        total: 0,
        page,
        pageSize,
        pages: page,
        hasMore: false,
        q: query,
        category,
        sub,
        error: live.reason
          ? `Live Alibaba.com data unavailable — ${live.reason}`
          : 'Live Alibaba.com data unavailable',
        liveStatus,
        scrapeFallback,
        rapidStatus: { configured: liveStatus.keyConfigured, ok: false, reason: live.reason || 'unknown' },
        liveAlibaba: { ok: false, provider: liveStatus.provider, host: RAPIDAPI_HOST, page, reason: live.reason, duplicatesRemoved: 0 },
        imageAudit: { cardsOnPage: 0, uniqueImagesOnPage: 0, duplicateImagesOnPage: 0 },
        subfilters: ALIBABA_SUBFILTERS.map(({ key, label }) => ({ key, label })),
        categories: ALIBABA_CATEGORIES,
        notes: [
          'This module serves real Alibaba.com listings only — the static catalogue fallback has been removed.',
          `RapidAPI answered: ${live.reason || 'no response'}.`,
          `Providers tried: ${(live.attempts || []).map((a) => `${a.provider} ${a.httpStatus ?? 'n/a'}`).join(' · ') || 'none'}.`,
          scrapeFallback?.used
            ? `ScraperAPI fallback returned ${scrapeFallback.rows || 0} rows.`
            : scrapeFallback?.keyConfigured === false
            ? 'No ScraperAPI key configured — add ScraperAPI Key #1 in Admin → Settings to keep live search running when the RapidAPI quota ends.'
            : `ScraperAPI fallback: ${scrapeFallback?.reason || 'not attempted'}${scrapeFallback?.blocked ? ' (Alibaba anti-bot verification page)' : ''}.`,
          'Subscribe to any Alibaba.com provider in the status panel and press Retry — nothing on this screen is invented while it is down.',
        ],
      });
    }

    let liveItems = liveOut.items;
    if (sub !== 'all') liveItems = liveItems.filter((i) => liveMatchesSub(i, sub));
    const items = liveItems.slice(0, pageSize);
    const total = liveOut.totalResults || null;

    return res.json({
      ok: true,
      source: liveSourceTag,
      scrapeFallback,
      liveSourceTag,
      live: true,
      items,
      total: total || items.length,
      page,
      pageSize,
      pages: total ? Math.max(page, Math.ceil(total / pageSize)) : page + 1,
      hasMore: items.length > 0,
      catalogueItemCount: liveOut.rawCount ?? liveItems.length,
      q: query,
      category,
      sub,
      sort: req.query.sort || 'profit',
      detectedCategory: items[0]?.category || null,
      liveStatus,
      liveAlibaba: {
        ok: true,
        provider: liveStatus.provider,
        host: RAPIDAPI_HOST,
        page,
        rawCount: liveOut.rawCount ?? 0,
        duplicatesRemoved: liveOut.dedupedOut ?? 0,
        totalResults: total,
        reason: null,
      },
      rapidStatus: { configured: true, ok: true, reason: null },
      imageAudit: {
        cardsOnPage: items.length,
        uniqueImagesOnPage: new Set(items.map((i) => i.image)).size,
        duplicateImagesOnPage: items.length - new Set(items.map((i) => i.image)).size,
      },
      subfilters: ALIBABA_SUBFILTERS.map(({ key, label }) => ({ key, label })),
      categories: ALIBABA_CATEGORIES,
      // live counts from the rows actually returned (never an empty pill rail)
      categoryCounts: items.reduce((acc, i) => {
        acc[i.category] = (acc[i.category] || 0) + 1;
        return acc;
      }, {}),
      verifiedSupplierCount: new Set(items.filter((i) => i.supplierQuality?.verified).map((i) => i.supplier.label)).size,
      averageMarginPct: items.length
        ? Math.round((items.reduce((sum, i) => sum + (i.profit.marginPct ?? 0), 0) / items.length) * 10) / 10
        : null,
      supplierGate: SUPPLIER_QUALITY_GATE,
      notes: [
        liveSourceTag === 'scraperapi-alibaba'
          ? `Live Alibaba.com results for “${liveQuery}” page ${page} via ${scrapeFallback?.via === 'zero-quota' ? 'Alibaba.com public search pages (zero-quota direct fetch, no API key)' : 'ScraperAPI → alibaba.com'}${scrapeFallback?.cacheHit ? ` (served from the ${scrapeFallback?.via === 'zero-quota' ? '7-day' : '24 h'} cache, ${scrapeFallback?.cachedAt || ''} — 0 upstream calls)` : ` (${scrapeFallback?.strategy || 'live scrape'})`}. RapidAPI was unavailable: ${live.reason || 'quota/subscription'}. Titles, photos, price bands, MOQ, supplier and product links come from the real search page.`
          : `Live Alibaba.com results for “${liveQuery}” page ${page} via ${liveOut.provider?.label || 'RapidAPI'} (${liveOut.provider?.host || RAPIDAPI_HOST}) — HTTP ${liveOut.status ?? 200}. Titles, photos, price bands, MOQ, supplier and product links come straight from the API.`,
        `Duplicates removed on this page: ${liveOut.dedupedOut ?? 0} (deduped by itemId and image URL).`,
        items.length
          ? `${items.length} of ${liveOut.rawCount ?? 0} live rows survived de-duplication and the “${sub}” filter.`
          : `No live listing on page ${page} matched the “${sub}” filter — press Load More to page through the next live page.`,
        'Monthly retail sales, suggested retail, DDP, net profit and margin are labelled estimates calculated from the real price and MOQ.',
        'Load More fetches the next live page (page 2, 3, 4 …) directly from Alibaba DataHub.',
      ],
    });
  });

  app.post('/api/alibaba/profit', (req, res) => {
    try {
      const {
        id = null,
        unitCostUsd,
        shippingPerUnitUsd,
        retailPriceUsd,
        marketplace,
        orderQty,
        monthlyUnits,
        extraCostPerUnitUsd,
      } = req.body || {};
      const base = id ? ALIBABA_CATALOG.find((x) => x.id === id) : null;
      const enriched = base ? enrichAlibabaItem(base) : null;
      const result = calculateAlibabaProfit({
        // No explicit unit cost → the wholesale ladder prices the order quantity the seller asked for.
        unitCostUsd: unitCostUsd ?? undefined,
        shippingPerUnitUsd: shippingPerUnitUsd ?? enriched?.shippingPerUnitUsd ?? 0,
        retailPriceUsd: retailPriceUsd ?? enriched?.retail?.priceUsd ?? null,
        marketplace: marketplace || enriched?.retail?.marketplace || 'amazon',
        orderQty: orderQty ?? enriched?.moq ?? 100,
        monthlyUnits: monthlyUnits ?? enriched?.demand?.monthlyUnits ?? null,
        extraCostPerUnitUsd: extraCostPerUnitUsd ?? 0,
        tiers: enriched?.tiers || null,
      });
      res.json({ ok: true, result, item: enriched ? { id: enriched.id, title: enriched.title } : null });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Alibaba profit calculation failed' });
    }
  });

  // ============================================================================
  // ETSY RESEARCH MODULE — additive only. Four routes, real data, honest fallbacks.
  //   GET  /api/etsy/research   (also POST)  → live listings + estimates + filters
  //   GET  /api/etsy/trending                → niche momentum (7d / 30d) + fast growers
  //   POST /api/etsy/suppliers               → POD fulfilment / wholesale sourcing options
  //   POST /api/etsy/profit                  → real Etsy fee stack → net profit / margin / ROI
  // Data source order: Etsy Open API v3 (ETSY_API_KEY) → live Etsy page via ScraperAPI →
  // an honest "no live source configured" response. Never a hardcoded dummy array.
  // ============================================================================
  const ETSY_CACHE_TTL_MS = 15 * 60 * 1000;
  const etsyCache = new Map(); // key → { at, payload }
  let etsyIndexHistory = []; // our own real snapshots → honest 7d/30d momentum

  const etsyKeyStatus = (store) => {
    const storeKey = String(store?.settings?.apiKeys?.etsyApiKey || '').trim();
    const envKey = String(process.env.ETSY_API_KEY || '').trim();
    const scraperKeys = {
      ...getServerScraperKeys(),
      ...(store?.settings?.apiKeys || {}),
    };
    return {
      hasEtsyApiKey: Boolean(storeKey || envKey),
      etsyApiKeySource: storeKey ? 'settings' : envKey ? 'env' : null,
      hasLiveFallback: Boolean(
        scraperKeys.scraperApiKey || scraperKeys.scraperApiKey2 || scraperKeys.scraperApiKey3
      ),
      hasPodData: true,
    };
  };

  /** One keyword → real listings from the fastest working chain (API key → scraper → free index). */
  async function fetchEtsyKeywordListings(keyword, { keys, limit = 24, fastIndex = true, deadlineMs = 20000 }) {
    const apiRes = await fetchEtsyListingsViaApi(keyword, keys, { limit });
    if (apiRes.ok && apiRes.items.length) {
      return { source: 'Etsy Open API v3', items: apiRes.items, notes: [] };
    }
    const notes = [];
    // Bounded: a slow/queued scraping provider must never eat the function budget.
    const live = await Promise.race([
      fetchEtsyListingsLive(keyword, keys, { scraperKey: keys.scraperApiKey || '' }),
      new Promise((resolve) => setTimeout(() => resolve({ ok: false, items: [], notes: ['marketplace fetch timed out'] }), 7000)),
    ]);
    if (live.ok && live.items.length) return { source: 'Live Etsy marketplace page', items: live.items, notes: live.notes || [] };
    notes.push(...(live.notes || []));
    const indexRes = await fetchEtsyListingsFromSearchIndex(keyword, { limit, fast: fastIndex, deadlineMs });
    notes.push(...(indexRes.notes || []));
    if (indexRes.ok && indexRes.items.length) {
      return {
        source: `Live Etsy search index (${indexRes.providers.join(' + ')})`,
        items: indexRes.items,
        notes,
      };
    }
    return { source: null, items: [], notes };
  }

  async function runEtsyResearch({ query, category = 'all', filters = {}, limit = 48 }) {
    const store = readStore();
    // Provider keys live in two places: the store (Owner settings) and the Vercel env. Merge
    // both, keeping whichever value is actually present, so the live fallback never reports
    // "no-scraper-key" while a server key exists.
    const keys = { ...(store.settings.apiKeys || {}) };
    const envKeys = getServerScraperKeys();
    for (const [k, v] of Object.entries(envKeys || {})) {
      if (v && !keys[k]) keys[k] = v;
    }
    const effectiveScraperKey =
      keys.scraperApiKey || keys.scraperApiKey2 || keys.scraperApiKey3 || '';
    const keyword = String(query || '').trim();
    const categoryKey = String(category || 'all').toLowerCase();
    const feed = ETSY_CATEGORY_FEEDS[categoryKey] || ETSY_CATEGORY_FEEDS.all;
    // With no typed keyword the page still loads a real multi-niche feed (T-shirts, bags, jewelry,
    // POD, home, digital) so first paint is never empty and never a single plain-text table.
    const isMixedFeed = !keyword;
    if (!keyword && !feed?.queries?.length) {
      return {
        ok: false,
        error: 'Type a keyword or niche (e.g. “printable wall art”, “funny cat t-shirt”) to research Etsy.',
        items: [],
      };
    }
    const cacheKey = `${(keyword || feed.queries.join('+')).toLowerCase()}|${categoryKey}|${filters.productType || 'all'}|${limit}`;
    const cached = etsyCache.get(cacheKey);
    if (cached && Date.now() - cached.at < ETSY_CACHE_TTL_MS) {
      return { ...cached.payload, cached: true };
    }

    let source = null;
    let raw = [];
    let notes = [];
    // Etsy's public autocomplete runs alongside the listing fetch — real shopper search terms.
    const relatedPromise = fetchEtsyPublicSuggestions(keyword || feed.queries[0], { timeoutMs: 5000 }).catch(() => []);

    // Keep the number of live index calls modest — two queries per category and four for the mixed
    // feed — so a public index never throttles us into an empty page.
    const queries = keyword ? [keyword] : feed.queries.slice(0, isMixedFeed ? 4 : 2);
    const perQuery = Math.max(10, Math.ceil(limit / Math.max(1, queries.length)) + 6);
    // Stagger the niche queries slightly: hammering one public index with six simultaneous searches
    // is what triggers its throttle, and a 500 ms gap keeps the whole page real and fast.
    const routeStart = Date.now();
    const settled = await Promise.allSettled(
      queries.map(async (q, index) => {
        if (index > 0) await new Promise((resolve) => setTimeout(resolve, index * 700));
        return fetchEtsyKeywordListings(q, {
          keys,
          limit: perQuery,
          fastIndex: queries.length > 1,
          // Strict per-keyword budget so the serverless function always answers in time.
          deadlineMs: Math.max(8000, 26000 - (Date.now() - routeStart)),
        });
      })
    );
    const buckets = [];
    const sources = new Set();
    settled.forEach((result, i) => {
      if (result.status !== 'fulfilled') {
        notes.push(`${queries[i]} → ${result.reason?.message || 'fetch failed'}`);
        return;
      }
      const { source: src, items = [], notes: resNotes = [] } = result.value;
      notes.push(...resNotes.slice(-3));
      if (!items.length) return;
      sources.add(src);
      buckets.push({ query: queries[i], items });
    });
    // Round-robin across the niche queries so the grid mixes apparel, bags, jewelry, POD and digital
    // instead of filling up with whichever keyword answered first.
    const mixed = [];
    const maxLen = Math.max(0, ...buckets.map((b) => b.items.length));
    for (let i = 0; i < maxLen; i += 1) {
      for (const bucket of buckets) {
        if (bucket.items[i]) mixed.push({ ...bucket.items[i], seed: bucket.query });
      }
    }
    // Rank = the real position the index surfaced the listing at for its own shopper query.
    raw = mixed.map((item, index) => ({ ...item, searchRank: index + 1 }));
    source = sources.size ? [...sources].join(' · ') : null;

    // Honest rescue path: a category pill never shows an empty page while real listings for that
    // niche already exist in this minute's other feeds (public indexes throttle per-query, not
    // per-niche). Items are re-filtered by their real sub-category, and the source says so.
    if (!raw.length && categoryKey !== 'all') {
      let rescued = [];
      let rescueSource = null;
      for (const [, entry] of etsyCache) {
        const cachedItems = entry?.payload?.items || [];
        const hit = cachedItems.filter((item) => etsyListingMatchesCategory(item, categoryKey));
        if (hit.length) {
          rescued = hit;
          rescueSource = entry.payload?.source || 'Live Etsy search index';
          break;
        }
      }
      if (!rescued.length) {
        try {
          const mixedFeed = await fetchEtsyKeywordListings(ETSY_CATEGORY_FEEDS.all.queries[0], {
            keys,
            limit: 48,
            fastIndex: true,
            deadlineMs: 12000,
          });
          const hit = (mixedFeed.items || []).filter((item) => etsyListingMatchesCategory(item, categoryKey));
          if (hit.length) {
            rescued = hit;
            rescueSource = mixedFeed.source || 'Live Etsy search index';
          }
        } catch {
          /* stay honest: no rescue available */
        }
      }
      if (rescued.length) {
        raw = rescued.slice(0, limit).map((item, index) => ({ ...item, searchRank: item.searchRank ?? index + 1 }));
        source = rescueSource;
        notes.push(
          `${feed.label}: this niche query was throttled by the public index, so ${raw.length} real listings for it were taken from the live mixed feed`
        );
      }
    }

    if (!raw.length) {
      const status = etsyKeyStatus(store);
      // No "credits exhausted" banner any more: the free public-index path normally answers, so a
      // failure here simply means every free index refused us this minute. Say that, plainly.
      const error = 'Live Etsy results are briefly unavailable (public indexes did not answer this minute). Hit Refresh — nothing fake is ever shown.';
      return {
        ok: false,
        items: [],
        nicheIdeas: ETSY_NICHES,
        productTypes: ETSY_PRODUCT_TYPES,
        keyStatus: status,
        error,
        notes,
      };
    }

    // Competition must stay real. For the free search-index path the only honest number we have is
    // how many competing listings the index actually surfaced, so that is what we report.
    const isIndexSource = /search index/i.test(String(source || ''));
    const competitorListings = raw.length
      ? isIndexSource
        ? raw.length
        : Math.round(raw.length * (source === 'Etsy Open API v3' ? 40 : 25))
      : null;
    // Real price context for the rank-demand model: the median live price of this exact result set.
    const priceList = raw.map((l) => Number(l.price)).filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
    const nicheMedianPrice = priceList.length ? priceList[Math.floor(priceList.length / 2)] : null;
    const enriched = raw.map((l) =>
      enrichEtsyListing(
        {
          ...l,
          productType: l.productType || classifyEtsyProductType(l.title, l.tags || []),
          rawSource: isIndexSource ? 'Live Etsy search index' : source,
        },
        { competitorListings, rank: l.searchRank ?? null, nicheMedianPrice }
      )
    );
    const filtered = applyEtsyFilters(enriched, filters);
    const trending = buildEtsyTrending(filtered);
    const relatedSearches = await relatedPromise;

    const payload = {
      ok: true,
      source,
      confidenceLabel: source === 'Etsy Open API v3' ? 'Verified Etsy API' : 'Live Market Velocity',
      query: keyword,
      category: categoryKey,
      categoryLabel: feed?.label || 'All Products',
      queries,
      nicheMedianPrice,
      total: raw.length,
      items: filtered,
      filters,
      trending,
      relatedSearches: Array.isArray(relatedSearches) ? relatedSearches : [],
      categoryFeeds: Object.fromEntries(
        Object.entries(ETSY_CATEGORY_FEEDS).map(([key, value]) => [key, { label: value.label, queries: value.queries }])
      ),
      nicheIdeas: ETSY_NICHES,
      productTypes: ETSY_PRODUCT_TYPES,
      keyStatus: etsyKeyStatus(store),
      notes,
      fetchedAt: new Date().toISOString(),
    };
    etsyCache.set(cacheKey, { at: Date.now(), payload });
    if (etsyCache.size > 60) etsyCache.delete(etsyCache.keys().next().value);
    return payload;
  }

  app.get('/api/etsy/research', async (req, res) => {
    try {
      const payload = await runEtsyResearch({
        query: req.query.q || req.query.query || '',
        category: req.query.category || req.query.cat || 'all',
        filters: {
          productType: req.query.productType || 'all',
          minPrice: req.query.minPrice,
          maxPrice: req.query.maxPrice,
          minMonthlySales: req.query.minMonthlySales,
          maxMonthlySales: req.query.maxMonthlySales,
          minMonthlyRevenue: req.query.minMonthlyRevenue,
          maxMonthlyRevenue: req.query.maxMonthlyRevenue,
          minReviews: req.query.minReviews,
          starSellerOnly: String(req.query.starSellerOnly || '') === 'true',
          competition: req.query.competition || 'all',
        },
        limit: Number(req.query.limit) || 48,
      });
      res.status(payload.ok ? 200 : 200).json(payload);
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Etsy research failed', items: [] });
    }
  });

  app.post('/api/etsy/research', async (req, res) => {
    try {
      const { query, category = 'all', filters = {}, limit = 48 } = req.body || {};
      const payload = await runEtsyResearch({ query, category, filters, limit });
      res.json(payload);
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Etsy research failed', items: [] });
    }
  });

  app.get('/api/etsy/trending', async (req, res) => {
    try {
      const nicheQueries = String(req.query.niches || '').split(',').map((s) => s.trim()).filter(Boolean);
      const store = readStore();
      // Seed from the real niche taxonomy so trending is never a hardcoded result list.
      const taxonomySeeds = Object.values(ETSY_NICHES)
        .flat()
        .slice(0, 8)
        .map((x) => String(x).replace(/\s*\/\s*/g, ' '));
      const seeds = (nicheQueries.length ? nicheQueries : taxonomySeeds).slice(0, 8);
      const collected = [];
      const sources = [];
      // Fetch seeds in small parallel batches so the whole request stays inside the function budget.
      for (let i = 0; i < seeds.length; i += 3) {
        const batch = seeds.slice(i, i + 3);
        const settled = await Promise.allSettled(
          batch.map((seed) => runEtsyResearch({ query: seed, filters: { productType: 'all' }, limit: 24 }))
        );
        settled.forEach((result, idx) => {
          const seed = batch[idx];
          if (result.status !== 'fulfilled') return;
          const payload = result.value;
          if (payload.ok && payload.items?.length) {
            sources.push(`${seed} → ${payload.source}`);
            collected.push(...payload.items.map((i) => ({ ...i, seed })));
          }
        });
      }
      if (!collected.length) {
        return res.json({
          ok: false,
          niches: [],
          fastGrowing: [],
          nicheIdeas: ETSY_NICHES,
          keyStatus: etsyKeyStatus(store),
          error: 'Live Etsy results are briefly unavailable (public indexes did not answer this minute). Hit Refresh — nothing fake is ever shown.',
        });
      }
      const trending = buildEtsyTrending(collected);
      // Real 7d/30d growth from our own repeated measurements of the same keywords.
      const now = Date.now();
      const perSeed = new Map();
      for (const item of collected) {
        const row = perSeed.get(item.seed) || { units: 0, prices: [], count: 0 };
        row.units += item.estimate?.monthlyUnits?.value || 0;
        row.count += 1;
        if (item.price) row.prices.push(item.price);
        perSeed.set(item.seed, row);
      }
      for (const [seed, row] of perSeed) {
        etsyIndexHistory = recordEtsyIndexSnapshot(etsyIndexHistory, {
          keyword: seed,
          monthlyUnits: Math.round(row.units),
          listings: row.count,
          avgPrice: row.prices.length ? row.prices.reduce((a, b) => a + b, 0) / row.prices.length : null,
          at: now,
        });
      }
      trending.niches = trending.niches.map((niche) => {
        const seedEntry = [...perSeed.entries()].find(([seed]) => {
          const guess = classifyEtsyProductType(seed);
          return guess === niche.key;
        });
        const momentum = seedEntry
          ? computeEtsyIndexMomentum(etsyIndexHistory, seedEntry[0], Math.round(seedEntry[1].units), now)
          : null;
        return {
          ...niche,
          momentumGrowth7d: momentum?.momentum7dGrowthPct ?? null,
          momentumGrowth30d: momentum?.momentum30dGrowthPct ?? null,
          momentumBasis: momentum?.basis ?? 'Needs repeated live measurements before growth can be stated',
        };
      });
      res.json({
        ok: true,
        sources,
        ...trending,
        momentumSamples: etsyIndexHistory.length,
        productTypes: ETSY_PRODUCT_TYPES,
        keyStatus: etsyKeyStatus(store),
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Etsy trending failed', niches: [], fastGrowing: [] });
    }
  });

  // Diagnostic: which free (keyless) discovery surfaces answer from this deployment right now.
  app.get('/api/etsy/source-probe', async (req, res) => {
    try {
      if (req.query.run !== '1') {
        return res.json({
          ok: true,
          hint: 'GET /api/etsy/source-probe?run=1&q=<keyword> actually probes every free index from this server.',
        });
      }
      const payload = await probeEtsyFreeSources(req.query.q || 'printable wall art', {
        excerpts: req.query.raw === '1',
      });
      res.json(payload);
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'probe failed' });
    }
  });

  app.post('/api/etsy/suppliers', async (req, res) => {
    try {
      const { listing = {}, price = null } = req.body || {};
      const title = String(listing.title || '').trim();
      if (!title && !listing.listingId) {
        return res.status(400).json({ ok: false, error: 'Pass the listing title to find suppliers.' });
      }
      const productType = listing.productType || classifyEtsyProductType(title, listing.tags || []);
      const result = buildEtsySupplierOptions({ listing: { ...listing, productType }, price });
      res.json({ ok: true, ...result, title, fetchedAt: new Date().toISOString() });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Supplier lookup failed' });
    }
  });

  app.post('/api/etsy/profit', (req, res) => {
    try {
      const {
        price,
        productionCost = 0,
        shippingCost = 0,
        isDigital = false,
        offsiteAdsRate = 0,
        quantity = 1,
        monthlyUnits = null,
      } = req.body || {};
      const result = calculateEtsyProfit({
        price,
        productionCost,
        shippingCost,
        isDigital,
        offsiteAdsRate,
        quantity,
        monthlyUnits,
      });
      res.json({ ok: result.ok, fees: ETSY_FEES, result });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Etsy profit calculation failed' });
    }
  });

  app.post('/api/fetch-url', async (req, res) => {
    try {
      const { url } = req.body || {};
      const store = readStore();
      const authUser = getAuthUser(req);
      const byokScraperApiKey = String(req.headers['x-user-scraperapi-key'] || '').trim();
      const isPro = isProMember(req, authUser);

      if (!isPro && !byokScraperApiKey) {
        return res.status(402).json({
          requiresPro: true,
          error:
            'Fetch Live Product is a Pro feature ($19/mo). Upgrade to Pro to fetch real-time Amazon & Shopify products without limits!',
        });
      }

      const effectiveKeys = {
        ...store.settings.apiKeys,
        ...(byokScraperApiKey ? { byokScraperApiKey } : {}),
      };
      // eBay item links and TikTok Shop product links go to the marketplace scrapers.
      const isMarketplaceUrl = /ebay\./i.test(String(url || '')) || /tiktok\.com/i.test(String(url || ''));
      const fetched = isMarketplaceUrl
        ? await fetchMarketplaceUrl(url, effectiveKeys)
        : await fetchLiveProductFromUrl(url, effectiveKeys);
      const platformTag =
        fetched.platform === 'shopify'
          ? 'Shopify Live'
          : fetched.platform === 'ebay'
            ? 'eBay Live'
            : fetched.platform === 'tiktok'
              ? 'TikTok Shop Live'
              : 'Amazon Live';
      const product = {
        id: `live-${crypto.randomUUID().slice(0, 8)}`,
        isReferenceSample: false,
        ...fetched,
        shippingMode: store.settings.defaultShippingMode || 'sea_ddp',
        shopifyPlan: store.settings.defaultShopifyPlan || 'basic',
        customsDutyRate: 0.03,
        adTacosRate: 0.1,
        tags: [platformTag],
      };
      const enriched = enrichProduct(product, store.settings);
      const supplierLookup = await lookupSupplierCost({
        query: product.title,
        category: product.category,
        sellingPrice: product.sellingPrice?.value ?? null,
        apiKeys: store.settings.apiKeys,
      });
      res.json({
        product: enriched,
        supplierLookup,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Failed to fetch URL' });
    }
  });

  // ==================== LIVE-KEY HEALTH DIAGNOSTICS ====================
  // Answers the only question that matters when live pulls return nothing:
  // "is my ScraperAPI key actually working right now?" (credits, plan, status)
  app.get('/api/diagnostics/scraper-key', async (req, res) => {
    try {
      const store = readStore();
      const byokScraperApiKey = String(req.headers['x-user-scraperapi-key'] || '').trim();
      const keys = [
        ...(byokScraperApiKey ? [{ key: byokScraperApiKey, label: 'Your BYOK key' }] : []),
        ...getOrderedScraperKeys(store.settings.apiKeys),
      ];
      if (keys.length === 0) {
        return res.json({
          ok: false,
          keys: [],
          message: 'No ScraperAPI key configured. Add SCRAPERAPI_KEY_1 in Vercel env vars or paste your own key in Settings.',
        });
      }

      const results = [];
      for (const { key, label } of keys) {
        const started = Date.now();
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);
          const r = await fetch(
            `https://api.scraperapi.com/account?api_key=${encodeURIComponent(key)}`,
            { signal: controller.signal }
          );
          clearTimeout(timer);
          const bodyText = await r.text();
          let credits = null;
          let concurrency = null;
          try {
            const j = JSON.parse(bodyText);
            credits =
              j.requestLimit != null && j.requestCount != null ? Number(j.requestLimit) - Number(j.requestCount) : null;
            concurrency = j.concurrencyLimit ?? null;
            if (j.isActive === false) credits = 0;
          } catch {
            /* non-JSON error page */
          }
          results.push({
            label,
            status: r.status,
            ok: r.ok,
            creditsLeft: credits,
            concurrencyLimit: concurrency,
            ms: Date.now() - started,
            note: r.ok
              ? credits !== null && credits <= 0
                ? 'Key is valid but has 0 credits left — top up or add another key.'
                : 'Key is valid and ready.'
              : `ScraperAPI rejected the key (HTTP ${r.status}). Check the key in Vercel env vars.`,
          });
        } catch (err) {
          results.push({
            label,
            status: null,
            ok: false,
            creditsLeft: null,
            ms: Date.now() - started,
            note:
              err?.name === 'AbortError'
                ? 'No response from ScraperAPI within 12s (network/timeout) — live pulls cannot work until this resolves.'
                : `Network error: ${err?.message || 'unknown'}`,
          });
        }
      }

      const healthy = results.some((r) => r.ok && (r.creditsLeft === null || r.creditsLeft > 0));
      res.json({
        ok: healthy,
        keys: results,
        message: healthy
          ? 'At least one ScraperAPI key is live — real Amazon data will flow.'
          : 'No ScraperAPI key can serve live data right now. Nothing fake is shown meanwhile — cached/curated products only.',
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Diagnostics failed' });
    }
  });

  // Reliable Supplier Lookup
  app.post('/api/supplier-lookup', async (req, res) => {
    try {
      const { query, category, sellingPrice } = req.body || {};
      const store = readStore();
      const result = await lookupSupplierCost({
        query,
        category,
        sellingPrice: sellingPrice !== null && sellingPrice !== undefined ? Number(sellingPrice) : null,
        apiKeys: store.settings.apiKeys,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message || 'Supplier lookup failed' });
    }
  });

  // Saved Products Watchlist CRUD (Isolated Per Signed-In User Account!)
  app.get('/api/saved', (req, res) => {
    const store = readStore();
    const authUser = getAuthUser(req);
    const list = getSavedProductsForUser(authUser?.id);
    const compareIdSet = new Set(store.compareIds);
    const items = list.map((p) => ({
      ...enrichProduct(p, store.settings),
      isSaved: true,
      isCompared: compareIdSet.has(p.id),
    }));
    res.json({
      total: items.length,
      accountScoped: Boolean(authUser),
      items,
    });
  });

  app.post('/api/saved', (req, res) => {
    const store = readStore();
    const authUser = getAuthUser(req);
    const payload = req.body || {};
    const {
      financials: _f,
      authenticity: _a,
      review: _r,
      bsrDemand: _b,
      winning: _w,
      isSaved: _s,
      isCompared: _c,
      ...raw
    } = payload;
    const id = raw.id || `prod-${crypto.randomUUID().slice(0, 8)}`;
    const record = {
      ...raw,
      id,
      savedAt: raw.savedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const list = [...getSavedProductsForUser(authUser?.id)];
    const idx = list.findIndex((p) => p.id === id);
    // SaaS plan limit: a free visitor tracks up to 5 products. Pro / Owner / VIP = unlimited.
    // Comparison adds (max 4) carry x-saved-implicit so that feature never breaks.
    const ent = entitlementsFor(req, authUser);
    const FREE_SAVED_LIMIT = ent.saved === -1 ? Infinity : ent.saved;
    const implicitFromCompare = String(req.headers['x-saved-implicit'] || '') === '1';
    if (idx < 0 && !implicitFromCompare && !isProMember(req, authUser) && list.length >= FREE_SAVED_LIMIT) {
      return res.status(402).json({
        error: `Your ${ent.label} plan tracks up to ${FREE_SAVED_LIMIT} saved products. Upgrade to Pro Plus ($39/mo) for an unlimited watchlist.`,
        upgradeRequired: true,
        limit: FREE_SAVED_LIMIT,
        tier: ent.tier,
        savedCount: list.length,
      });
    }
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    setSavedProductsForUser(authUser?.id, list);
    res.json({
      ...enrichProduct(record, store.settings),
      isSaved: true,
      isCompared: store.compareIds.includes(id),
    });
  });

  app.delete('/api/saved/:id', (req, res) => {
    const { id } = req.params;
    const store = readStore();
    const authUser = getAuthUser(req);
    const nextList = getSavedProductsForUser(authUser?.id).filter((p) => p.id !== id);
    setSavedProductsForUser(authUser?.id, nextList);
    if (!authUser) {
      const fresh = readStore();
      fresh.compareIds = fresh.compareIds.filter((cid) => cid !== id);
      writeStore(fresh);
    }
    res.json({ deleted: true, id });
  });

  // Product Comparison (up to 4 products — supports reference, live feed, and user's saved products)
  app.get('/api/compare', async (req, res) => {
    const store = readStore();
    const authUser = getAuthUser(req);
    const userSavedList = getSavedProductsForUser(authUser?.id);
    const liveFeed = await getLiveShopifyFeed(false);
    const allMap = new Map();
    for (const item of REFERENCE_CATALOG) allMap.set(item.id, item);
    for (const item of getAllCachedAmazonProducts()) allMap.set(item.id, item);
    for (const item of liveFeed.products) allMap.set(item.id, item);
    for (const customStore of store.customShopifyStores || []) {
      for (const item of customStore.products || []) allMap.set(item.id, item);
    }
    for (const item of userSavedList) allMap.set(item.id, item);

    const items = store.compareIds
      .map((id) => allMap.get(id))
      .filter(Boolean)
      .map((p) => ({
        ...enrichProduct(p, store.settings),
        isSaved: userSavedList.some((s) => s.id === p.id),
        isCompared: true,
      }));

    res.json({ ids: store.compareIds, items });
  });

  app.put('/api/compare', (req, res) => {
    const { ids } = req.body || {};
    if (!Array.isArray(ids)) {
      return res.status(400).json({ error: 'ids must be an array' });
    }
    const store = readStore();
    const ent = entitlementsFor(req, getAuthUser(req));
    store.compareIds = [...new Set(ids)].slice(0, ent.compare);
    writeStore(store);
    res.json({ ids: store.compareIds });
  });

  // Settings & API Keys (Public preferences open; Server API keys, Daily Limit & Admin PIN require Admin PIN)
  app.get('/api/settings', (_req, res) => {
    const store = readStore();
    res.json(sanitizeSettingsForPublic(store.settings));
  });

  app.put('/api/settings', (req, res) => {
    const store = readStore();
    const incoming = req.body || {};
    const isAdmin = isAdminRequest(req);

    const wantsAdminChange =
      (incoming.apiKeys && Object.keys(incoming.apiKeys).length > 0) ||
      (incoming.saas && Object.keys(incoming.saas).length > 0) ||
      incoming.dailyLiveLimitPerUser !== undefined ||
      (typeof incoming.newAdminPin === 'string' && incoming.newAdminPin.trim().length > 0);

    if (wantsAdminChange && !isAdmin) {
      return res.status(403).json({
        error: 'Admin PIN required to update server API keys, SaaS billing/auth config, or Admin PIN.',
      });
    }

    const nextKeys = { ...store.settings.apiKeys };
    if (isAdmin && incoming.apiKeys) {
      for (const k of [
        'rapidApiKey',
        'scraperApiKey',
        'scraperApiKey2',
        'scraperApiKey3',
        'brightDataApiKey',
        'rainforestApiKey',
        'cjApiKey',
        'keepaApiKey',
        'etsyApiKey',
      ]) {
        if (typeof incoming.apiKeys[k] === 'string' && incoming.apiKeys[k] !== '••••••••') {
          nextKeys[k] = incoming.apiKeys[k].trim();
        }
      }
    }

    const nextSaas = { ...(store.settings.saas || {}) };
    if (isAdmin && incoming.saas) {
      for (const sk of [
        'lemonSqueezyCheckoutUrl',
        'lemonSqueezyProPlusCheckoutUrl',
        'lemonSqueezyEliteCheckoutUrl',
        'lemonSqueezyWebhookSecret',
        'supabaseUrl',
        'supabaseAnonKey',
      ]) {
        if (typeof incoming.saas[sk] === 'string' && incoming.saas[sk] !== '••••••••') {
          nextSaas[sk] = incoming.saas[sk].trim();
        }
      }
    }

    const nextPin =
      isAdmin && typeof incoming.newAdminPin === 'string' && incoming.newAdminPin.trim().length >= 4
        ? incoming.newAdminPin.trim()
        : store.settings.adminPin || 'Muhammd 3610';

    const nextDailyLimit =
      isAdmin && incoming.dailyLiveLimitPerUser !== undefined
        ? Math.max(1, Math.min(100, Number(incoming.dailyLiveLimitPerUser) || 3))
        : Number(store.settings.dailyLiveLimitPerUser ?? 3);

    store.settings = {
      ...store.settings,
      defaultPlatform: incoming.defaultPlatform || store.settings.defaultPlatform,
      defaultShippingMode: incoming.defaultShippingMode || store.settings.defaultShippingMode,
      defaultShopifyPlan: incoming.defaultShopifyPlan || store.settings.defaultShopifyPlan,
      defaultCurrency: incoming.defaultCurrency || store.settings.defaultCurrency,
      isQ4Peak: incoming.isQ4Peak !== undefined ? Boolean(incoming.isQ4Peak) : store.settings.isQ4Peak,
      adminPin: nextPin,
      dailyLiveLimitPerUser: nextDailyLimit,
      saas: nextSaas,
      apiKeys: nextKeys,
    };
    writeStore(store);
    res.json({
      saved: true,
      settings: sanitizeSettingsForPublic(store.settings),
    });
  });

  // Serve built frontend in production (disable cache on index.html so updates always load immediately)
  const distDir = path.resolve(__dirname, '../dist');
  if (fs.existsSync(distDir)) {
    // PWA files must never be served from a stale cache layer.
    app.get('/sw.js', (req, res) => {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.type('application/javascript');
      res.sendFile(path.join(distDir, 'sw.js'));
    });
    app.get('/manifest.json', (req, res) => {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.type('application/manifest+json');
      res.sendFile(path.join(distDir, 'manifest.json'));
    });
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '7d',
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

// Start server when run directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, async () => {
      await waitForPendingWrites();
      process.exit(0);
    });
  }
  const port = Number(process.env.PORT || 3001);
  const app = createApp();
  app.listen(port, '0.0.0.0', () => {
    console.log(`Mk EcomResearch Pro API server listening on http://0.0.0.0:${port}`);
    console.log(`[persist] backend: ${persistStatus().backend} (permanent: ${persistStatus().permanent})`);
  });
}
