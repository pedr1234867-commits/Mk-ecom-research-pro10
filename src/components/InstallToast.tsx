import React from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Info, X, Download } from 'lucide-react';
import { APK_DOWNLOAD_MESSAGE } from '../utils/apk';

export type InstallToastKind = 'shared' | 'fallback' | 'installed' | 'apk' | null;

/**
 * The whole "instructions" experience, reduced to one line.
 * `apk`      → the signed Android APK just started downloading (1 tap, no browser menu).
 * `shared`   → the iOS/macOS Share Sheet just opened, so the user only needs the last tap.
 * `fallback` → the browser had no native prompt ready; one short hint instead of a 3-step modal.
 */
export const InstallToast: React.FC<{
  kind: InstallToastKind;
  isApple?: boolean;
  onClose: () => void;
  /** Optional secondary action (e.g. "Install options" → opens the modal with the APK link). */
  onMore?: () => void;
}> = ({ kind, isApple, onClose, onMore }) => {
  if (!kind) return null;

  const message =
    kind === 'apk'
      ? APK_DOWNLOAD_MESSAGE
      : kind === 'installed'
      ? 'Installed — the MK icon is on your home screen.'
      : kind === 'shared'
      ? isApple
        ? 'Share sheet open — tap “Add to Home Screen”, then “Add”.'
        : 'Share menu open — choose “Add to Dock”, then “Add”.'
      : 'One tap install is not ready yet — use your browser menu ⋮ → “Install app”.';

  const good = kind === 'installed' || kind === 'shared' || kind === 'apk';

  // Portaled to <body>: the install button lives inside the header / sidebar, whose `backdrop-filter`
  // would otherwise trap `position: fixed` and glue the toast to the top of the screen (clipped).
  const content = (
    <div
      role="status"
      data-install-toast={kind}
      className={`fixed z-[60] left-3 right-3 sm:left-auto sm:right-6 sm:max-w-sm bottom-[5.5rem] lg:bottom-6 rounded-xl border px-3 py-2.5 shadow-2xl shadow-black/60 backdrop-blur-md flex items-start gap-2 ${
        good
          ? 'border-emerald-500/45 bg-[#08150f] ring-1 ring-emerald-500/15'
          : 'border-amber-500/45 bg-[#171004] ring-1 ring-amber-500/15'
      }`}
    >
      {kind === 'apk' ? (
        <Download className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
      ) : good ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
      ) : (
        <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
      )}
      <div className="flex-1 min-w-0">
        <p className={`text-[11.5px] leading-snug font-semibold ${good ? 'text-emerald-100' : 'text-amber-100'}`}>
          {message}
        </p>
        {onMore && (
          <button
            type="button"
            onClick={onMore}
            className="mt-1 text-[10.5px] font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-2"
          >
            Install options
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss install hint"
        className="p-0.5 rounded text-slate-400 hover:text-white shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};
