import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, X } from 'lucide-react';
import { LIQUID_EASE } from '@/components/common/MotionPrimitives';

interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success';
}

export interface PushToastInput {
  variant?: 'info' | 'success' | 'error';
  title: string;
  description?: string;
}

interface ToastContextValue {
  showToast: (message: string, tone?: 'info' | 'success') => void;
  push: (input: PushToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      window.setTimeout(() => dismiss(id), 3200);
    },
    [dismiss],
  );

  const push = useCallback(
    (input: PushToastInput) => {
      const message = input.description ? `${input.title}: ${input.description}` : input.title;
      showToast(message, input.variant === 'success' ? 'success' : 'info');
    },
    [showToast],
  );

  return (
    <ToastContext.Provider value={{ showToast, push }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed right-4 bottom-20 z-50 flex flex-col gap-2 lg:bottom-5"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.22, ease: LIQUID_EASE }}
              className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/95 px-4 py-3 text-sm text-[var(--color-text-primary)] shadow-[var(--shadow-lg)] backdrop-blur-md"
            >
              {toast.tone === 'success' ? (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[var(--color-accent-green)]"
                  aria-hidden="true"
                />
              ) : (
                <Info
                  className="h-4 w-4 shrink-0 text-[var(--color-accent-blue)]"
                  aria-hidden="true"
                />
              )}
              <span className="flex-1">{toast.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(toast.id)}
                className="rounded p-0.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return { showToast: () => undefined, push: () => undefined };
  }
  return ctx;
}
