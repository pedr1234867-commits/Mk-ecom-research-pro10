/**
 * SCRAPERAPI CLIENT — the paid-quota escape hatch
 * ------------------------------------------------------------------------------------------
 * When RapidAPI answers 429 (monthly quota) or 403 (not subscribed), the app still needs REAL live
 * data. This client drives the ScraperAPI keys the user already saved in Admin Settings / env:
 *
 *   Settings: apiKeys.scraperApiKey, apiKeys.scraperApiKey2, apiKeys.scraperApiKey3 (+ BYOK)
 *   Env:      SCRAPERAPI_KEY_1, SCRAPERAPI_KEY (aliases SCRAPER_API_KEY), SCRAPERAPI_KEY_2/3
 *
 * Rotation: a key that answers 401 / 403 / 429 (invalid or out of credits) is skipped and the next
 * key is tried, so an exhausted ScraperAPI account never blocks a healthy backup key.
 *
 * Nothing is hardcoded and nothing is logged unmasked — only `maskScraperKey()` output leaves here.
 */

import { getOrderedScraperKeys } from './supplierEngine.js';
import { getServerScraperKeys } from '../security.js';

export function maskScraperKey(key) {
  const value = String(key || '');
  if (!value) return null;
  return value.length <= 8 ? '••••' : `${value.slice(0, 4)}…${value.slice(-4)}`;
}

/**
 * Ordered ScraperAPI key chain: saved Settings keys first, then server env keys.
 * @returns {{key:string,label:string,source:'settings'|'env'}[]}
 */
export function scraperApiKeyChain(apiKeys = {}) {
  const chain = [];
  const seen = new Set();
  const push = (key, label, source) => {
    const value = String(key || '').trim();
    if (!value || value.length < 8 || seen.has(value)) return;
    seen.add(value);
    chain.push({ key: value, label, source });
  };

  for (const entry of getOrderedScraperKeys(apiKeys || {})) push(entry.key, entry.label, 'settings');

  let envKeys = {};
  try {
    envKeys = getServerScraperKeys() || {};
  } catch { /* security module unavailable */ }
  push(envKeys.scraperApiKey, 'SCRAPERAPI_KEY_1 (env)', 'env');
  push(envKeys.scraperApiKey2, 'SCRAPERAPI_KEY_2 (env)', 'env');
  push(envKeys.scraperApiKey3, 'SCRAPERAPI_KEY_3 (env)', 'env');

  return chain;
}

export function scraperApiConfigured(apiKeys = {}) {
  return scraperApiKeyChain(apiKeys).length > 0;
}

export function buildScraperApiUrl({ apiKey, url, render = false, premium = false, countryCode = 'us', autoparse = false, deviceType = null, keepHeaders = false }) {
  const params = new URLSearchParams();
  params.set('api_key', apiKey);
  params.set('url', url);
  if (countryCode) params.set('country_code', countryCode);
  if (render) params.set('render', 'true');
  if (premium) params.set('premium', 'true');
  if (autoparse) params.set('autoparse', 'true');
  if (deviceType) params.set('device_type', deviceType);
  if (keepHeaders) params.set('keep_headers', 'true');
  // Tests / self-hosting can point the client at a mock endpoint; production always uses ScraperAPI.
  const base = String(process.env.SCRAPERAPI_BASE_URL || 'https://api.scraperapi.com').replace(/\/+$/, '');
  return `${base}/?${params.toString()}`;
}

/**
 * One ScraperAPI request with automatic key rotation.
 * @returns {Promise<{ok:boolean,status:number|null,body:string,json:any,keyLabel:string|null,keyMasked:string|null,keySource:string|null,ms:number,error:string|null,attempts:object[]}>}
 */
export async function scraperApiFetch({
  url,
  apiKeys = {},
  render = false,
  premium = false,
  countryCode = 'us',
  autoparse = false,
  timeoutMs = 45000,
  requireJson = false,
} = {}) {
  const chain = scraperApiKeyChain(apiKeys);
  const attempts = [];
  const startedAt = Date.now();

  if (!chain.length) {
    return {
      ok: false,
      status: null,
      body: '',
      json: null,
      keyLabel: null,
      keyMasked: null,
      keySource: null,
      ms: 0,
      error: 'no-scraperapi-key',
      reason: 'No ScraperAPI key configured (Settings scraperApiKey or SCRAPERAPI_KEY env)',
      attempts,
    };
  }

  if (!/^https?:\/\//i.test(String(url || ''))) {
    return { ok: false, status: null, body: '', json: null, keyLabel: null, keyMasked: null, keySource: null, ms: 0, error: 'bad-url', reason: `Not an absolute URL: ${url}`, attempts };
  }

  for (const { key, label, source } of chain) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const t0 = Date.now();
    try {
      const res = await fetch(
        buildScraperApiUrl({ apiKey: key, url, render, premium, countryCode, autoparse }),
        { signal: controller.signal, headers: { accept: requireJson ? 'application/json' : 'text/html,application/json;q=0.9,*/*;q=0.8' } }
      );
      const body = await res.text();
      let json = null;
      if (autoparse || requireJson) {
        try { json = JSON.parse(body); } catch { json = null; }
      }
      const attempt = { keyLabel: label, keyMasked: maskScraperKey(key), keySource: source, status: res.status, ms: Date.now() - t0, render, premium, url };
      attempts.push(attempt);

      const keyLevelFailure = res.status === 401 || res.status === 403 || res.status === 429;
      const jsonError = json && (json.error || json.errors) && !Array.isArray(json.results) && !Array.isArray(json.products);

      if (res.ok && !jsonError) {
        return {
          ok: true,
          status: res.status,
          body,
          json,
          keyLabel: label,
          keyMasked: attempt.keyMasked,
          keySource: source,
          ms: Date.now() - startedAt,
          error: null,
          attempts,
        };
      }

      const creditsGone = /exhausted|credits|quota|upgrade your plan/i.test(body || '');
      attempt.message = creditsGone
        ? 'ScraperAPI credits exhausted this month (403/429) — upgrade the plan or add a backup key'
        : jsonError
        ? String(json.error || json.errors).slice(0, 200)
        : body.slice(0, 200);
      attempt.creditsExhausted = creditsGone;
      if (!keyLevelFailure) {
        // The key is fine but this URL/plan failed (404, 500, blocked target…) — stop rotating keys.
        return {
          ok: false,
          status: res.status,
          body,
          json,
          keyLabel: label,
          keyMasked: attempt.keyMasked,
          keySource: source,
          ms: Date.now() - startedAt,
          error: `scraperapi-${res.status}`,
          reason: attempt.message || `ScraperAPI HTTP ${res.status}`,
          attempts,
        };
      }
    } catch (err) {
      attempts.push({
        keyLabel: label,
        keyMasked: maskScraperKey(key),
        keySource: source,
        status: null,
        ms: Date.now() - t0,
        render,
        premium,
        url,
        message: err?.name === 'AbortError' ? `timeout after ${timeoutMs}ms` : err?.message || 'network error',
      });
    } finally {
      clearTimeout(timer);
    }
  }

  const last = attempts[attempts.length - 1] || {};
  const credits = attempts.some((a) => a.status === 429 || a.creditsExhausted);
  return {
    ok: false,
    status: last.status ?? null,
    body: '',
    json: null,
    keyLabel: last.keyLabel || null,
    keyMasked: last.keyMasked || null,
    keySource: last.keySource || null,
    ms: Date.now() - startedAt,
    error: credits ? 'scraperapi-no-credits' : 'scraperapi-failed',
    reason: credits
      ? 'ScraperAPI credits exhausted on every configured key (403/429) — upgrade the plan or add a backup key in Admin → Settings'
      : last.message || 'ScraperAPI could not fetch the page',
    attempts,
  };
}
