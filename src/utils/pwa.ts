/**
 * Cross-platform PWA install plumbing.
 *
 * - Captures `beforeinstallprompt` (Chrome / Edge on Android, Windows, Mac, Linux)
 *   at import time so the event is never missed, and exposes a one-call prompt.
 * - Detects iOS / iPadOS Safari and macOS Safari, where no install prompt exists
 *   and the user must be walked through Share → Add to Home Screen / Add to Dock.
 * - Detects when the app is already running inside the installed standalone app.
 */

import { isAndroidDevice, isApkAvailable, startApkDownload } from './apk';

export type InstallPlatform = 'chromium' | 'ios-safari' | 'mac-safari' | 'android-apk' | 'other';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedThisSession = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* ignore */
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the event so our own button can trigger the native 1-click prompt later.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    installedThisSession = true;
    deferredPrompt = null;
    try {
      localStorage.setItem('ecom_pwa_installed', '1');
      localStorage.removeItem('ecom_pwa_banner_dismissed_at');
    } catch {
      /* ignore */
    }
    emit();
  });

  const media = window.matchMedia?.('(display-mode: standalone)');
  media?.addEventListener?.('change', emit);
}

export function subscribeToInstallState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True once Chrome/Edge/Brave has fired beforeinstallprompt (native prompt available). */
export function hasNativePrompt(): boolean {
  return Boolean(deferredPrompt);
}

/** True when the app is already opened as an installed app (standalone window). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const modes = ['standalone', 'window-controls-overlay', 'fullscreen', 'minimal-ui'];
    if (modes.some((mode) => window.matchMedia?.(`(display-mode: ${mode})`).matches)) return true;
    if ((window.navigator as unknown as { standalone?: boolean }).standalone === true) return true;
    if (document.referrer.startsWith('android-app://')) return true;
    return false;
  } catch {
    return false;
  }
}

export function wasInstalledBefore(): boolean {
  try {
    return installedThisSession || localStorage.getItem('ecom_pwa_installed') === '1';
  } catch {
    return installedThisSession;
  }
}

/** Whether the OS/browser can actually install the app right now. */
export function canInstall(): boolean {
  if (typeof window === 'undefined') return false;
  if (isStandalone()) return false;
  return true;
}

export function detectInstallPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'other';
  // Android gets the signed .apk — one tap, no browser menu, on every Android browser.
  if (isAndroidDevice()) return 'android-apk';
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS 13+ reports a desktop Mac UA but exposes touch points
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  const isSafari = /Safari/.test(ua) && !/Chrome|CriOS|Edg|OPR|Firefox|FxiOS|SamsungBrowser/.test(ua);
  if (isIOS) return 'ios-safari';
  if (isSafari && /Macintosh/.test(ua)) return 'mac-safari';
  if (deferredPrompt) return 'chromium';
  if (/Android|Windows NT|Macintosh|CrOS|Linux/.test(ua) && /Chrome|Chromium|Edg|OPR|Brave/.test(ua)) return 'chromium';
  return 'other';
}

export interface InstallResult {
  outcome: 'accepted' | 'dismissed' | 'unavailable';
}

/** Fires the native install prompt when available. */
export async function promptInstall(): Promise<InstallResult> {
  if (!deferredPrompt) return { outcome: 'unavailable' };
  try {
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      deferredPrompt = null;
      emit();
    }
    return { outcome: choice.outcome };
  } catch {
    return { outcome: 'unavailable' };
  }
}

/* ---------------- one-tap install flow (Android · Windows · Mac · iPhone) ---------------- */

/** Give Chrome/Edge a moment to fire `beforeinstallprompt` before we fall back. */
export async function waitForPrompt(maxMs = 1500): Promise<boolean> {
  if (hasNativePrompt()) return true;
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (hasNativePrompt()) return true;
  }
  return hasNativePrompt();
}

export type InstallFlowResult = 'installed' | 'dismissed' | 'shared' | 'apk' | 'fallback';

/**
 * One tap, zero instructions:
 * - Android / Windows / Mac Chrome & Edge → fires the native beforeinstallprompt dialog.
 * - iPhone / iPad / Mac Safari → opens the native Share Sheet straight away so the user
 *   only has to tap “Add to Home Screen” in the menu that just appeared.
 * - Anything else → 'fallback' so the caller can show a one-line hint.
 */
export async function runInstallFlow(): Promise<InstallFlowResult> {
  if (!canInstall()) return 'dismissed';
  const platform = detectInstallPlatform();

  // --- Android: straight to the official signed APK (no browser menu, no confusion) ---
  // If the APK has not been deployed yet we quietly continue into the normal PWA prompt below,
  // so the button is never broken.
  if (platform === 'android-apk') {
    const ready = await isApkAvailable();
    if (ready && startApkDownload()) return 'apk';
  }

  if (platform === 'ios-safari' || platform === 'mac-safari') {
    const nav = navigator as Navigator & { share?: (data?: ShareData) => Promise<void> };
    if (typeof nav.share === 'function') {
      try {
        await nav.share({
          title: 'Mk EcomResearch Pro',
          text: 'Install Mk EcomResearch Pro',
          url: window.location.origin,
        });
      } catch {
        /* the user closed the sheet, or the browser refused — the caption still helps */
      }
      return 'shared';
    }
    return 'fallback';
  }

  if (!(await waitForPrompt())) return 'fallback';
  const { outcome } = await promptInstall();
  if (outcome === 'accepted') return 'installed';
  if (outcome === 'dismissed') return 'dismissed';
  return 'fallback';
}

/* ---------------- smart banner dismissal (remembered for 14 days) ---------------- */

const BANNER_KEY = 'ecom_pwa_banner_dismissed_at';
const BANNER_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export function isBannerDismissed(): boolean {
  try {
    const raw = localStorage.getItem(BANNER_KEY);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at)) return true;
    return Date.now() - at < BANNER_SNOOZE_MS;
  } catch {
    return false;
  }
}

export function dismissBanner(): void {
  try {
    localStorage.setItem(BANNER_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}
