/**
 * RAPIDAPI KEY RESOLUTION (Alibaba Sourcing + live retail market prices)
 * ------------------------------------------------------------------------------------------
 * Resolution order used by every live RapidAPI call (server/engines/rapidAlibaba.js and
 * server/engines/marketPriceEngine.js):
 *
 *   1. the RapidAPI key saved by the admin in Settings   (store.settings.apiKeys.rapidApiKey)
 *   2. HARDCODED_RAPIDAPI_KEY  — the active subscribed key, compiled into the server build so a
 *      Vercel deploy can NEVER 403 because of a missing/blank/dirty env var (this is the primary
 *      server fallback, and it is tried BEFORE process.env.RAPIDAPI_KEY)
 *   3. process.env.RAPIDAPI_KEY                           (legacy / ops override, last resort)
 *
 * Keys are normalised before use: surrounding quotes/backticks/whitespace from a copy-paste are
 * stripped, and placeholders ("PASTE_…", "mock-key", "your-key", <20 chars) are rejected instead
 * of being sent to RapidAPI, so a dirty Settings value can never shadow the hardcoded key.
 *
 * The chain advances automatically when RapidAPI answers 401 / 403 / 429 for the current key,
 * so an expired env key can never block a working subscription.
 *
 * SECURITY NOTE: this file holds a live RapidAPI credential so the module keeps working without
 * a redeploy. Move it to a Vercel environment variable (RAPIDAPI_KEY) and delete the literal here
 * if you ever make this repository public.
 */

export const DEFAULT_RAPIDAPI_KEY = '1f3d02065fmshb7951bbe8fd46eep1cd8e8jsn802ca21419bf';

/** The hardcoded primary server fallback key (same credential, explicit name for the engines). */
export const HARDCODED_RAPIDAPI_KEY = DEFAULT_RAPIDAPI_KEY;

const PLACEHOLDER_KEY = /^(paste|your|mock|test|dummy|xxx+|changeme|placeholder|todo|replace)/i;

/**
 * Clean a key coming from Settings / env before it is ever sent to RapidAPI.
 * Returns '' for blank, obviously fake or truncated values.
 */
export function normalizeRapidApiKey(value) {
  let key = String(value ?? '').trim();
  if (!key) return '';
  key = key.replace(/^[\s"'`]+/, '').replace(/[\s"'`]+$/, '').trim();
  if (key.length < 20) return '';
  if (PLACEHOLDER_KEY.test(key)) return '';
  if (!/^[A-Za-z0-9._-]+$/.test(key)) return '';
  return key;
}

/** Never log or return a full key — only enough to recognise which one was used. */
export function maskRapidApiKey(key) {
  const value = String(key || '');
  if (!value) return null;
  return value.length <= 10 ? '••••' : `${value.slice(0, 8)}…${value.slice(-4)}`;
}

/**
 * Shared key chain for every RapidAPI feature (Alibaba sourcing + retail market lookups).
 * Explicit keys (Settings) first, then the active default, then the legacy env var.
 */
export function resolveRapidApiKeyChain(explicit = []) {
  const chain = [];
  const push = (value, source) => {
    const key = normalizeRapidApiKey(value);
    if (key && !chain.some((entry) => entry.key === key)) chain.push({ key, source });
  };
  (Array.isArray(explicit) ? explicit : [explicit]).forEach((k) => push(k, 'settings'));
  // primary server fallback: the hardcoded subscribed key, ahead of any env var
  push(HARDCODED_RAPIDAPI_KEY, 'default');
  push(process.env.RAPIDAPI_KEY, 'env');
  return chain;
}
