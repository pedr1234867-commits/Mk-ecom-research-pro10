import React, { useCallback, useEffect, useState } from 'react';
import { Download, X, Share, PackageOpen } from 'lucide-react';
import { APK_SIZE_LABEL } from '../utils/apk';
import { InstallToast } from './InstallToast';
import type { InstallToastKind } from './InstallToast';
import {
  canInstall,
  detectInstallPlatform,
  dismissBanner,
  isBannerDismissed,
  isStandalone,
  runInstallFlow,
  subscribeToInstallState,
  wasInstalledBefore,
} from '../utils/pwa';

/**
 * Dismissible "smart" install banner.
 * Shows once per device (snoozed 14 days on dismiss), never inside the installed app,
 * and routes to the native prompt or the iOS/macOS instructions automatically.
 */
export const InstallBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<InstallToastKind>(null);

  useEffect(() => {
    const refresh = () => {
      const blocked = !canInstall() || isStandalone() || wasInstalledBefore() || isBannerDismissed();
      setReady(!blocked);
      if (blocked) setVisible(false);
    };
    refresh();
    const unsub = subscribeToInstallState(refresh);
    // small delay so the banner never fights with first paint
    const timer = setTimeout(() => {
      refresh();
      setVisible((current) => current || (!isStandalone() && !wasInstalledBefore() && !isBannerDismissed() && canInstall()));
    }, 6000);
    return () => {
      unsub();
      clearTimeout(timer);
    };
  }, []);

  const handleClose = useCallback(() => {
    dismissBanner();
    setVisible(false);
  }, []);

  // One tap: native install dialog on Android/Windows/Mac, native Share Sheet on iPhone.
  const handleInstall = useCallback(async () => {
    const result = await runInstallFlow();
    if (result === 'installed') {
      setVisible(false);
      setToast('installed');
      return;
    }
    if (result === 'apk') setToast('apk');
    else if (result === 'shared') setToast('shared');
    else if (result === 'fallback') setToast('fallback');
  }, []);

  const platform = detectInstallPlatform();
  const isApple = platform === 'ios-safari' || platform === 'mac-safari';
  const isAndroid = platform === 'android-apk';

  return (
    <>
      {ready && visible && (
        <div className="fixed z-40 bottom-[4.75rem] lg:bottom-6 right-3 left-3 sm:left-auto sm:right-6 sm:max-w-sm rounded-2xl border border-emerald-500/40 bg-[#0F1620]/95 backdrop-blur-md shadow-2xl shadow-black/60 p-3 pr-2.5">
          <div className="flex items-start gap-2.5">
            <img src="/icons/icon-192.png" alt="" className="w-10 h-10 rounded-xl shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-extrabold text-white leading-tight">Install Mk EcomResearch Pro</div>
              <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                {isAndroid
                  ? `Direct .apk download (${APK_SIZE_LABEL}) — tap Open to install, no browser menu.`
                  : isApple
                  ? 'Full-screen, offline-friendly, MK icon on your home screen.'
                  : 'Runs in its own window like a native app — no browser tabs.'}
              </div>
              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={handleInstall}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11.5px] font-extrabold transition-colors"
                >
                  {isAndroid ? (
                    <PackageOpen className="w-3.5 h-3.5" />
                  ) : isApple ? (
                    <Share className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {isAndroid ? 'Download APK' : 'Install App'}
                </button>
                <button type="button" onClick={handleClose} className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 px-1">
                  Not now
                </button>
              </div>
            </div>
            <button type="button" onClick={handleClose} aria-label="Dismiss install banner" className="p-1 rounded-lg text-slate-500 hover:text-white shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      <InstallToast
        kind={toast}
        isApple={isApple}
        onClose={() => setToast(null)}

      />
    </>
  );
};
