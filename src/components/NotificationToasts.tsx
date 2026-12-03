import { CheckCircle2, KeyRound, PackageCheck, ShoppingBag, X } from 'lucide-react';
import { AppToastNotification } from '../utils/notifications';

interface NotificationToastsProps {
  toasts: AppToastNotification[];
  onDismiss: (id: string) => void;
  onOpenToast: (toast: AppToastNotification) => void;
}

export function NotificationToasts({
  toasts,
  onDismiss,
  onOpenToast,
}: NotificationToastsProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md space-y-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const isReady = toast.kind === 'customer-ready';
        const isReceived = toast.kind === 'customer-received';
        const isSupplierNew = toast.kind === 'supplier-new-order';

        const containerClass = isReady
          ? 'border-emerald-300 bg-white/95 shadow-[0_12px_28px_-6px_rgba(16,185,129,0.28)]'
          : isReceived
          ? 'border-indigo-300 bg-white/95 shadow-[0_12px_28px_-6px_rgba(79,70,229,0.25)]'
          : 'border-rose-300 bg-white/95 shadow-[0_12px_28px_-6px_rgba(244,63,94,0.28)]';

        const iconBgClass = isReady
          ? 'bg-emerald-100 text-emerald-700'
          : isReceived
          ? 'bg-indigo-100 text-indigo-700'
          : 'bg-rose-100 text-[#FF1F2D]';

        const actionTextClass = isReady
          ? 'text-emerald-700'
          : isReceived
          ? 'text-indigo-700'
          : 'text-[#FF1F2D]';

        return (
          <div
            key={toast.id}
            role="status"
            onClick={() => onOpenToast(toast)}
            className={`pointer-events-auto cursor-pointer rounded-2xl border-2 backdrop-blur-md p-3.5 flex items-start gap-3 transition hover:brightness-[0.99] ${containerClass}`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBgClass}`}
            >
              {isReady ? (
                <PackageCheck className="w-5 h-5" />
              ) : isReceived ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <ShoppingBag className="w-5 h-5" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-slate-900 truncate">
                  {toast.title}
                </p>
                <span className={`text-[11px] font-bold shrink-0 ${actionTextClass}`}>
                  {isSupplierNew ? 'Open Orders' : 'View Order'}
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-snug">{toast.message}</p>
              {toast.secretKey && (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold tabular-nums">
                  <KeyRound className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span>Secret Key: {toast.secretKey}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss(toast.id);
              }}
              aria-label="Dismiss notification"
              className="w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
