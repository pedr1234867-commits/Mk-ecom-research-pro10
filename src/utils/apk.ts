/**
 * Direct Android APK install plumbing.
 *
 * The website ships the signed app at `/downloads/MkEcomPro.apk` (drop the file in `public/downloads/`),
 * or you can point `VITE_APK_URL` at a GitHub release asset / any CDN:
 *
 *   Vercel → Settings → Environment Variables → VITE_APK_URL = https://github.com/<you>/<repo>/releases/download/v1.0.0/MkEcomPro.apk
 *
 * Behaviour:
 *  - Android + APK reachable  → the tap starts the .apk download immediately (1 click, no browser menu).
 *  - Android + APK missing    → nothing breaks: the caller falls back to the normal PWA prompt/share flow.
 *  - iPhone / iPad / desktop  → untouched; they keep the native Share Sheet / PWA install.
 */

/** File name the browser saves it as. */
export const APK_FILE_NAME = 'MkEcomPro.apk';

/** Shown in the UI. Keep in sync with the real file (the banner text is part of the spec). */
export const APK_SIZE_LABEL = '2.3 MB';

/** Where the APK lives: /downloads/MkEcomPro.apk unless VITE_APK_URL overrides it. */
export const APK_URL: string = (() => {
  const fromEnv = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_APK_URL;
  const trimmed = typeof fromEnv === 'string' ? fromEnv.trim() : '';
  return trimmed || '/downloads/MkEcomPro.apk';
})();

/** Exact confirmation copy requested for the Android flow. */
export const APK_DOWNLOAD_MESSAGE = `Downloading ${APK_FILE_NAME} (${APK_SIZE_LABEL})… Tap Open when finished to install!`;

/** Android (Chrome, Samsung Internet, Mi Browser, WhatsApp's in-app browser, Brave…). */
export const isAndroidDevice = (): boolean =>
  typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');

/** Absolute URL — used for the HEAD probe and for cross-origin release links. */
export function apkAbsoluteUrl(url: string = APK_URL): string {
  try {
    return new URL(url, typeof window !== 'undefined' ? window.location.href : 'https://localhost').toString();
  } catch {
    return url;
  }
}

export const isCustomApkHost = (url: string = APK_URL): boolean => /^https?:\/\//i.test(url);

/**
 * Cheap same-origin/CDN HEAD probe so a missing APK never turns into a broken download.
 * Fails open (returns true) if the probe itself cannot run — the download attempt is harmless.
 */
export async function isApkAvailable(url: string = APK_URL, timeoutMs = 2500): Promise<boolean> {
  if (typeof fetch !== 'function') return true;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(apkAbsoluteUrl(url), {
      method: 'HEAD',
      signal: controller?.signal,
      cache: 'no-store',
      redirect: 'follow',
    });
    if (timer) clearTimeout(timer);
    if (res.status === 404) return false;

    // The site rewrites every unknown path to /index.html, so a missing APK answers 200 with HTML.
    // Never let that HTML be "downloaded" as an .apk — check what actually came back.
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentType.includes('text/html')) return false;
    if (contentLength > 0 && contentLength < 50_000) return false; // error page / placeholder
    if (contentType && !/android\.package-archive|octet-stream|application\/zip|binary/.test(contentType)) {
      return false;
    }
    // Some CDNs answer 403/405 to HEAD but still serve the file on GET — only hard 404s are fatal.
    return res.status < 400 || res.status === 403 || res.status === 405;
  } catch {
    if (timer) clearTimeout(timer);
    return true;
  }
}

/**
 * Kick off the download. A real <a download> click keeps the page in place and works in
 * Chrome / Samsung Internet / Mi Browser / Firefox Android; cross-origin links (GitHub releases)
 * open in a new tab so the current page is never lost.
 */
export function startApkDownload(url: string = APK_URL): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const link = document.createElement('a');
    link.href = apkAbsoluteUrl(url);
    link.download = APK_FILE_NAME;
    link.rel = 'noopener';
    if (isCustomApkHost(url)) link.target = '_blank';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => link.remove(), 0);
    return true;
  } catch {
    return false;
  }
}
