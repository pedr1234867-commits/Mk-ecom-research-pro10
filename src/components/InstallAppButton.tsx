import React, { useCallback, useEffect, useState } from 'react';
import { Download, MonitorDown, Smartphone, CheckCircle2, PackageOpen } from 'lucide-react';
import { APK_SIZE_LABEL } from '../utils/apk';
import { InstallInstructionsModal } from './InstallInstructionsModal';
import { InstallToast } from './InstallToast';
import type { InstallToastKind } from './InstallToast';
import {
  canInstall,
  detectInstallPlatform,
  hasNativePrompt,
  isStandalone,
  runInstallFlow,
  subscribeToInstallState,
  wasInstalledBefore,
} from '../utils/pwa';

interface Props {
  /** sidebar = full-width card button, footer = compact text button, mobile = icon button. */
  variant?: 'sidebar' | 'footer' | 'mobile';
}

/**
 * Smart cross-device install button — one tap, no instructions.
 * - Android (Chrome, Samsung Internet, Mi Browser, WhatsApp…) → immediately downloads the official
 *   signed MkEcomPro.apk, with a confirmation banner; the modal keeps a second one-tap APK link.
 * - Windows / Mac Chrome & Edge → fires the native beforeinstallprompt dialog.
 * - iPhone / iPad Safari and macOS Safari → opens the native Share Sheet immediately, with a
 *   single caption telling the user to tap “Add to Home Screen” in the menu that just opened.
 * - No prompt ready → one-line fallback hint instead of a multi-step modal.
 * - Hidden automatically inside the installed standalone app.
 */
export const InstallAppButton: React.FC<Props> = ({ variant = 'sidebar' }) => {
  const [promptReady, setPromptReady] = useState(hasNativePrompt());
  const [standalone, setStandalone] = useState(isStandalone());
  const [installed, setInstalled] = useState(wasInstalledBefore());
  const [modalOpen, setModalOpen] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const [toast, setToast] = useState<InstallToastKind>(null);

  useEffect(
    () =>
      subscribeToInstallState(() => {
        setPromptReady(hasNativePrompt());
        setStandalone(isStandalone());
        setInstalled(wasInstalledBefore());
      }),
    []
  );

  const platform = detectInstallPlatform();

  const handleClick = useCallback(async () => {
    if (!canInstall()) return;
    const result = await runInstallFlow();
    if (result === 'installed') {
      setJustInstalled(true);
      setToast('installed');
      setTimeout(() => setJustInstalled(false), 4000);
      return;
    }
    if (result === 'apk') {
      // The signed .apk download has started — say exactly what is happening next.
      setToast('apk');
      return;
    }
    if (result === 'shared') {
      setToast('shared');
      return;
    }
    if (result === 'fallback') {
      // Android without a deployed APK, iOS without navigator.share and any odd browser all get the
      // modal: it carries the direct APK link plus the (short) per-browser instructions.
      const platform = detectInstallPlatform();
      if (platform === 'android-apk' || platform === 'other') setModalOpen(true);
      else setToast('fallback');
    }
  }, []);

  if (standalone || installed) return null;

  const hint =
    platform === 'android-apk'
      ? `APK · ${APK_SIZE_LABEL} · 1 tap`
      : platform === 'ios-safari'
      ? 'iPhone · Share → Home Screen'
      : platform === 'mac-safari'
      ? 'Mac · Share → Add to Dock'
      : '1-click install';

  const modal = (
    <>
      <InstallInstructionsModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <InstallToast
        kind={toast}
        isApple={platform === 'ios-safari' || platform === 'mac-safari'}
        onClose={() => setToast(null)}
        onMore={() => {
          setToast(null);
          setModalOpen(true);
        }}
      />
    </>
  );

  if (variant === 'mobile') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          title="Install App"
          aria-label="Install App"
          className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 transition-colors"
        >
          <Download className="w-4 h-4" />
        </button>
        {modal}
      </>
    );
  }

  if (variant === 'footer') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-2"
        >
          <Download className="w-3.5 h-3.5" /> Install App
        </button>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="w-full group rounded-xl bg-gradient-to-r from-emerald-500/15 to-emerald-500/5 hover:from-emerald-500/25 hover:to-emerald-500/10 border border-emerald-500/35 px-3 py-2.5 text-left transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
            {justInstalled ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
          ) : platform === 'android-apk' ? (
            <PackageOpen className="w-3.5 h-3.5 text-emerald-300" />
          ) : (
            <Download className="w-3.5 h-3.5 text-emerald-300" />
          )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-extrabold text-emerald-200 leading-tight">
              {justInstalled ? 'Installed — open from your app list' : 'Install App'}
            </span>
            <span className="block text-[10px] text-emerald-300/70 leading-tight truncate">
              {promptReady && platform !== 'android-apk' ? 'Desktop, Android & iOS' : hint}
            </span>
          </span>
          {platform === 'ios-safari' || platform === 'mac-safari' ? (
            <Smartphone className="w-3.5 h-3.5 text-emerald-300/70 shrink-0" />
          ) : (
            <MonitorDown className="w-3.5 h-3.5 text-emerald-300/70 shrink-0" />
          )}
        </div>
      </button>
      {modal}
    </>
  );
};
