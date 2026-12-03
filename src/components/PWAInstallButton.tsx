import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'login' | 'header' | 'profile';
}

export function PWAInstallButton({ variant = 'login' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Automatically hide once running inside the installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const buttonElement =
    variant === 'header' ? (
      <button
        type="button"
        onClick={handleInstallClick}
        className="h-8 px-2.5 rounded-lg bg-white/95 hover:bg-white text-slate-900 text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1 shadow-xs active:scale-95 transition"
      >
        <Download className="w-3.5 h-3.5 text-[#FF1F2D] shrink-0" />
        <span>Install</span>
      </button>
    ) : variant === 'profile' ? (
      <div className="bg-white rounded-3xl border-2 border-slate-300/90 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.14),0_2px_8px_-2px_rgba(15,23,42,0.06)] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-rose-50 border-2 border-rose-200 text-[#FF1F2D] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900">Install App</h2>
            <p className="text-xs text-slate-600">
              Add Village Orders to your home screen.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleInstallClick}
          className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF4B1F] hover:brightness-105 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm active:scale-95 transition"
        >
          <Download className="w-4 h-4" />
          <span>Install App</span>
        </button>
      </div>
    ) : (
      <button
        type="button"
        onClick={handleInstallClick}
        className="w-full h-11 px-4 rounded-2xl border-2 border-rose-200 bg-rose-50/75 hover:bg-rose-100/80 text-rose-700 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs active:scale-[0.98] transition"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>
    );

  return (
    <>
      {buttonElement}

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white border-2 border-slate-200 shadow-2xl p-5 space-y-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/IMG_20261130_182620_a8dd6a5b.png"
                  alt="Village Orders"
                  className="w-11 h-11 rounded-full border border-slate-200 bg-white object-contain p-0.5 shrink-0"
                />
                <div>
                  <h3 id="pwa-install-title" className="text-base font-extrabold text-slate-900">
                    Install Village Orders
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isIOS ? 'Install on iPhone / iPad' : 'Install on your device'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-xs text-slate-700 bg-slate-50 rounded-2xl border border-slate-200 p-3.5">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-rose-100 text-rose-700 font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Tap the <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5" /> Share</strong> button in Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-rose-100 text-rose-700 font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-xs text-slate-700 bg-slate-50 rounded-2xl border border-slate-200 p-3.5">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-rose-100 text-rose-700 font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Open your browser menu (<strong>⋮</strong> in Chrome or Edge).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-rose-100 text-rose-700 font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
