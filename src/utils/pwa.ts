/**
 * Cross-platform PWA install plumbing.
 *
 * - Captures `beforeinstallprompt` (Chrome / Edge on Android, Windows, Mac, Linux)
 *   at import time so the event is never missed, and exposes a one-call prompt.
 * - Detects iOS / iPadOS Safari and macOS Safari, where no install prompt exists
 *   and the user must be walked through Share → Add to Home Screen / Add to Dock.
 * - Detects when the app is already running inside the installed standalone app.
 */

export type InstallPlatform = 'chromium' | 'ios-safari' | 'mac-safari' | 'other';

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
