import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Share, Plus, MonitorDown, Download, MoreVertical, Smartphone, CheckCircle2, ArrowRight, PackageOpen } from 'lucide-react';
import { detectInstallPlatform } from '../utils/pwa';
import {
  APK_DOWNLOAD_MESSAGE,
  APK_FILE_NAME,
  APK_SIZE_LABEL,
  isAndroidDevice,
  isApkAvailable,
  startApkDownload,
} from '../utils/apk';

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * 2-step visual instructions for browsers that have no programmatic install prompt
 * (iPhone / iPad Safari, macOS Safari) plus a graceful fallback for other browsers.
 */
export const InstallInstructionsModal: React.FC<Props> = ({ open, onClose }) => {
  const [apkState, setApkState] = useState<'idle' | 'checking' | 'missing'>('idle');

  const handleApkDownload = async () => {
    setApkState('checking');
    const ready = await isApkAvailable();
    if (ready && startApkDownload()) {
      setApkState('idle');
      return;
    }
    setApkState('missing');
  };

  if (!open) return null;

  const platform = detectInstallPlatform();
  const isIOS = platform === 'ios-safari';
  const isMacSafari = platform === 'mac-safari';

  const isAndroid = isAndroidDevice();
  const title = isAndroid
    ? 'Download MkEcomPro.apk'
    : isIOS
      ? 'Add to Home Screen'
      : isMacSafari
        ? 'Add to Dock'
        : 'Install Mk EcomResearch Pro';
  const subtitle = isAndroid
    ? `Official signed Android app · ${APK_SIZE_LABEL} · one tap`
    : isIOS
      ? 'Mk EcomResearch Pro · MK icon on your home screen'
      : isMacSafari
        ? 'Mk EcomResearch Pro · opens in its own window'
        : 'Mk EcomResearch Pro · add it to your desktop in one click';
  const step2Label = isIOS ? 'Add to Home Screen' : isMacSafari ? 'Add to Dock' : 'Install app';

  // Portaled to <body> so the overlay is always viewport-centred, even when triggered
  // from inside the sidebar (whose backdrop-filter would otherwise trap position: fixed).
  const content = (
    <div className="modal-shell fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm px-0 sm:p-4 overflow-y-auto">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-emerald-500/35 shadow-2xl shadow-black/60 overflow-hidden">
        <div className="modal-head flex items-center justify-between px-4 py-3 bg-[#0B0F14] border-b border-slate-800 rounded-t-3xl sm:rounded-t-2xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/icons/icon-192.png" alt="Mk EcomResearch Pro" className="w-9 h-9 rounded-xl shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white leading-tight truncate">{title}</div>
              <div className="text-[10.5px] text-emerald-300 leading-tight truncate">{subtitle}</div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1 shrink-0" aria-label="Close install instructions">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* ===== Direct signed APK — works on Mi Browser, Chrome, WhatsApp, Samsung Internet ===== */}
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
            <button
              type="button"
              onClick={handleApkDownload}
              disabled={apkState === 'checking'}
              data-apk-download="true"
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-slate-950 text-[13.5px] font-extrabold transition-colors"
            >
              <PackageOpen className="w-4 h-4" />
              {apkState === 'checking' ? 'Preparing download…' : `Download Android APK (${APK_SIZE_LABEL})`}
            </button>
            {apkState === 'missing' && (
              <div
                data-apk-missing="true"
                className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[10.5px] leading-snug text-amber-100"
              >
                The APK file is not published yet. Use your browser’s “Install app” / “Add to Home screen”
                option below — it installs the exact same app, instantly.
              </div>
            )}
            <div className="mt-2 text-[10.5px] leading-snug text-emerald-100/90">
              {APK_DOWNLOAD_MESSAGE} If the browser asks, allow “Install unknown apps” for this browser.
            </div>
            <div className="mt-1 text-[10px] text-emerald-200/60">
              File: {APK_FILE_NAME} · works on Mi Browser, Chrome, WhatsApp, Samsung Internet.
            </div>
          </div>

          {(isIOS || isMacSafari) ? (
            <>
              <Step
                index={1}
                icon={<Share className="w-4 h-4 text-sky-300" />}
                title={isIOS ? 'Tap the Share button' : 'Click the Share button'}
                body={
                  isIOS
                    ? 'It is the square with an arrow (⍐) in the Safari toolbar at the bottom of the screen. Scroll down the menu if you do not see it.'
                    : 'In Safari’s toolbar at the top of the window — the square with an arrow (⍐).'
                }
              />
              <ArrowRight className="w-4 h-4 text-slate-600 mx-auto rotate-90" />
              <Step
                index={2}
                icon={<Plus className="w-4 h-4 text-emerald-300" />}
                title={`Choose “${step2Label}”`}
                body={
                  isIOS
                    ? 'Scroll the share sheet and tap “Add to Home Screen”, then tap “Add”. The MK icon appears on your home screen like a native app.'
                    : 'Scroll the menu, choose “Add to Dock”, then click “Add”. Mk EcomResearch Pro opens in its own window.'
                }
              />
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-[11px] text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>
                  {isIOS
                    ? 'Only Safari can install on iPhone/iPad — if you are in Chrome or Instagram’s browser, open this page in Safari first.'
                    : 'Only Safari on macOS supports Add to Dock. In Chrome or Edge, use the install icon in the address bar instead.'}
                </span>
              </div>
            </>
          ) : (
            <>
              <Step
                index={1}
                icon={<MoreVertical className="w-4 h-4 text-sky-300" />}
                title="Open your browser menu"
                body="Click the ⋮ menu in Chrome or Edge (top-right of the window, or the ⋯ menu on Android)."
              />
              <ArrowRight className="w-4 h-4 text-slate-600 mx-auto rotate-90" />
              <Step
                index={2}
                icon={<MonitorDown className="w-4 h-4 text-emerald-300" />}
                title="Choose “Install app”"
                body="Pick “Install app” / “Add to Home screen”. Mk EcomResearch Pro then launches in its own window with the MK icon."
              />
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 px-3 py-2 text-[11px] text-slate-300 flex items-start gap-2">
                <Smartphone className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                <span>The install option appears once the page has loaded fully. If it is missing, reload and try again.</span>
              </div>
            </>
          )}
        </div>

        <div className="px-4 pb-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold transition-colors flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" /> Got it
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};

const Step: React.FC<{ index: number; icon: React.ReactNode; title: string; body: string }> = ({ index, icon, title, body }) => (
  <div className="flex items-start gap-3 rounded-xl bg-slate-950/70 border border-slate-800 p-3">
    <div className="relative shrink-0">
      <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center">{icon}</div>
      <span className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center">
        {index}
      </span>
    </div>
    <div className="min-w-0">
      <div className="text-[12.5px] font-bold text-white leading-tight">{title}</div>
      <div className="text-[11px] text-slate-400 leading-relaxed mt-0.5">{body}</div>
    </div>
  </div>
);
