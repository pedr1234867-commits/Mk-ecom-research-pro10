/**
 * RAPIDAPI KEY FALLBACK (Alibaba Sourcing)
 * ------------------------------------------------------------------------------------------
 * Resolution order used by /api/alibaba-search (see server/engines/rapidAlibaba.js):
 *
 *   1. the RapidAPI key saved by the admin in Settings   (store.settings.apiKeys.rapidApiKey)
 *   2. this active key                                    (DEFAULT_RAPIDAPI_KEY)
 *   3. process.env.RAPIDAPI_KEY                           (legacy / ops override)
 *
 * The chain advances automatically when RapidAPI answers 401 / 403 / 429 for the current key,
 * so an expired env key can never block a working subscription.
 *
 * SECURITY NOTE: this file holds a live RapidAPI credential so the module keeps working without
 * a redeploy. Move it to a Vercel environment variable (RAPIDAPI_KEY) and delete the literal here
 * if you ever make this repository public.
 */

export const DEFAULT_RAPIDAPI_KEY = '1f3d02065fmshb7951bbe8fd46eep1cd8e8jsn802ca21419bf';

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
    const key = String(value || '').trim();
    if (key && !chain.some((entry) => entry.key === key)) chain.push({ key, source });
  };
  (Array.isArray(explicit) ? explicit : [explicit]).forEach((k) => push(k, 'settings'));
  push(DEFAULT_RAPIDAPI_KEY, 'default');
  push(process.env.RAPIDAPI_KEY, 'env');
  return chain;
}
