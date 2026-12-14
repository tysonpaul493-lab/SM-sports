'use client';

import { AlertCircle, AlertTriangle, CheckCircle2, Info, RefreshCw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { extractAdminErrorMessage } from '@/lib/admin-api';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface AdminFeedbackContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
  confirmAction: (options: ConfirmOptions) => void;
}

const AdminFeedbackContext = createContext<AdminFeedbackContextValue | null>(null);

export function AdminFeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<ConfirmOptions | null>(null);
  const [busy, setBusy] = useState(false);

  const showToast = useCallback((message: string, variant: ToastVariant = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const confirmAction = useCallback((options: ConfirmOptions) => {
    setDialog(options);
  }, []);

  async function handleConfirm() {
    if (!dialog || busy) return;
    setBusy(true);
    try {
      await dialog.onConfirm();
      setDialog(null);
    } catch (err) {
      showToast(extractAdminErrorMessage(err, 'Action could not be completed'), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminFeedbackContext.Provider value={{ showToast, confirmAction }}>
      {children}

      {/* Toast Stack */}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className={`pointer-events-auto flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-lg ${
                t.variant === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : t.variant === 'info'
                    ? 'border-[#D4D0C7] bg-white text-[#142E24]'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {t.variant === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              ) : t.variant === 'info' ? (
                <Info className="h-4 w-4 shrink-0 text-[#142E24]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              )}
              <span className="flex-1">{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="rounded-full p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Confirmation Dialog */}
      <AnimatePresence>
        {dialog ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !busy && setDialog(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 6 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="admin-confirm-title"
              className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    dialog.destructive ? 'bg-red-100 text-red-600' : 'bg-[#EFECE6] text-[#142E24]'
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 id="admin-confirm-title" className="text-base font-extrabold text-[#111815]">
                    {dialog.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#646C68]">
                    {dialog.message}
                  </p>
                </div>
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setDialog(null)}
                  className="rounded-full border border-[#D4D0C7] px-4 py-2 text-xs font-bold text-[#111815] hover:bg-[#F7F6F2] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirm}
                  className={`rounded-full px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60 ${
                    dialog.destructive
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-[#142E24] hover:bg-[#D95D39]'
                  }`}
                >
                  {busy ? 'Processing...' : dialog.confirmText ?? 'Confirm'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </AdminFeedbackContext.Provider>
  );
}

export function useAdminFeedback() {
  const ctx = useContext(AdminFeedbackContext);
  if (!ctx) {
    return {
      showToast: () => {},
      confirmAction: (opts: ConfirmOptions) => {
        void opts.onConfirm();
      },
    };
  }
  return ctx;
}

export function TableSkeletonRows({ cols, rows = 4 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="animate-pulse">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx} className="p-3.5">
              <div className="h-3.5 w-full max-w-[140px] rounded-md bg-[#EFECE6]" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function TableEmptyRow({ cols, message }: { cols: number; message: string }) {
  return (
    <tr>
      <td colSpan={cols} className="p-8 text-center text-xs font-semibold text-[#646C68]">
        {message}
      </td>
    </tr>
  );
}

export function TableErrorRow({
  cols,
  message,
  onRetry,
}: {
  cols: number;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <tr>
      <td colSpan={cols} className="p-8 text-center">
        <p className="text-xs font-bold text-red-700">{message}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-4 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        ) : null}
      </td>
    </tr>
  );
}
