import React, { useCallback, useEffect, useState } from 'react';
import { Download, MonitorDown, Smartphone, CheckCircle2 } from 'lucide-react';
import { InstallInstructionsModal } from './InstallInstructionsModal';
import {
  canInstall,
  detectInstallPlatform,
  hasNativePrompt,
  isStandalone,
  promptInstall,
  subscribeToInstallState,
  wasInstalledBefore,
} from '../utils/pwa';

interface Props {
  /** sidebar = full-width card button, footer = compact text button, mobile = icon button. */
  variant?: 'sidebar' | 'footer' | 'mobile';
}

/**
 * Smart cross-device install button.
 * - Android / Windows / Mac Chrome & Edge → native 1-click install prompt.
 * - iPhone / iPad Safari and macOS Safari → 2-step Share → Add to Home Screen modal.
 * - Hidden automatically inside the installed standalone app.
 */
export const InstallAppButton: React.FC<Props> = ({ variant = 'sidebar' }) => {
  const [promptReady, setPromptReady] = useState(hasNativePrompt());
  const [standalone, setStandalone] = useState(isStandalone());
  const [installed, setInstalled] = useState(wasInstalledBefore());
  const [modalOpen, setModalOpen] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  useEffect(
    () =>
      subscribeToInstallState(() => {
        setPromptReady(hasNativePrompt());
        setStandalone(isStandalone());
        setInstalled(wasInstalledBefore());
      }),
    []
  );

  const handleClick = useCallback(async () => {
    if (!canInstall()) return;
    if (hasNativePrompt()) {
      const { outcome } = await promptInstall();
      if (outcome === 'accepted') {
        setJustInstalled(true);
        setTimeout(() => setJustInstalled(false), 4000);
      }
      if (outcome === 'unavailable') setModalOpen(true);
      return;
    }
    setModalOpen(true);
  }, []);

  if (standalone || installed) return null;

  const platform = detectInstallPlatform();
  const hint = platform === 'ios-safari' ? 'iPhone · Share → Home Screen' : platform === 'mac-safari' ? 'Mac · Share → Add to Dock' : '1-click install';

  const modal = <InstallInstructionsModal open={modalOpen} onClose={() => setModalOpen(false)} />;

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
            {justInstalled ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> : <Download className="w-3.5 h-3.5 text-emerald-300" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-extrabold text-emerald-200 leading-tight">
              {justInstalled ? 'Installed — open from your app list' : 'Install App'}
            </span>
            <span className="block text-[10px] text-emerald-300/70 leading-tight truncate">
              {promptReady ? 'Desktop, Android & iOS' : hint}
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
