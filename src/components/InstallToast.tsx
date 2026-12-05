import React from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';

export type InstallToastKind = 'shared' | 'fallback' | 'installed' | null;

/**
 * The whole "instructions" experience, reduced to one line.
 * `shared`   → the iOS/macOS Share Sheet just opened, so the user only needs the last tap.
 * `fallback` → the browser had no native prompt ready; one short hint instead of a 3-step modal.
 */
export const InstallToast: React.FC<{
  kind: InstallToastKind;
  isApple?: boolean;
  onClose: () => void;
}> = ({ kind, isApple, onClose }) => {
  if (!kind) return null;

  const message =
    kind === 'installed'
      ? 'Installed — the MK icon is on your home screen.'
      : kind === 'shared'
      ? isApple
        ? 'Share sheet open — tap “Add to Home Screen”, then “Add”.'
        : 'Share menu open — choose “Add to Dock”, then “Add”.'
      : 'One tap install is not ready yet — use your browser menu ⋮ → “Install app”.';

  const good = kind === 'installed' || kind === 'shared';

  return (
    <div
      role="status"
      className={`fixed z-[60] left-3 right-3 sm:left-auto sm:right-6 sm:max-w-sm bottom-[5.5rem] lg:bottom-6 rounded-xl border px-3 py-2.5 shadow-2xl shadow-black/60 backdrop-blur-md flex items-start gap-2 ${
        good ? 'border-emerald-500/45 bg-emerald-500/12' : 'border-amber-500/45 bg-amber-500/12'
      }`}
    >
      {good ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
      ) : (
        <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
      )}
      <p className={`text-[11.5px] leading-snug font-semibold flex-1 ${good ? 'text-emerald-100' : 'text-amber-100'}`}>
        {message}
      </p>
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
};
