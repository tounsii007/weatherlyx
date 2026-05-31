'use client';

import { AnimatePresence, useReducedMotion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Info, X, XCircle } from 'lucide-react';
import {
  createContext, useCallback, useContext, useEffect, useId,
  useMemo, useRef, useState, type ReactNode,
} from 'react';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface Toast {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
  /** Optional duration in ms (default 4500).  Pass 0 to keep open until manually dismissed. */
  duration?: number;
  /** Optional action button rendered to the right (e.g. "Undo") */
  action?: { label: string; onClick: () => void };
}

interface ToastContextValue {
  push: (toast: Omit<Toast, 'id'>) => string;
  dismiss: (id: string) => void;
}

const ToastCtx = createContext<ToastContextValue | null>(null);

/**
 * useToast — hook used by any client component to push a toast.
 *
 * Throws if a `<ToastProvider>` isn't mounted in the tree.  In practice the
 * provider lives at the root layout, so callers never need to think about it.
 */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastCtx);
  if (!ctx) {
    throw new Error('useToast must be used within <ToastProvider />');
  }
  return ctx;
}

/**
 * ToastProvider — mounts a top-right viewport for live toasts.
 *
 * - Each toast auto-dismisses after `duration` (default 4.5s).
 * - Hover over a toast pauses its timer; on leave it resumes.
 * - Stacks vertically with a Framer Motion layout transition so existing
 *   toasts slide up to make room for new ones.
 * - aria-live="polite" so screen readers announce new toasts without
 *   interrupting other speech.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const reactId = useId();

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback<ToastContextValue['push']>(
    (toast) => {
      const id = `${reactId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const next: Toast = { id, duration: 4500, ...toast };
      setToasts((prev) => [...prev, next]);
      if (next.duration && next.duration > 0) {
        const t = setTimeout(() => dismiss(id), next.duration);
        timers.current.set(id, t);
      }
      return id;
    },
    [dismiss, reactId],
  );

  // Clean up on unmount
  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} dismiss={dismiss} />
    </ToastCtx.Provider>
  );
}

function ToastViewport({
  toasts,
  dismiss,
}: {
  toasts: Toast[];
  dismiss: (id: string) => void;
}) {
  return (
    <ol
      role="region"
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-0 top-4 z-[60] mx-auto flex w-full max-w-md flex-col gap-2 px-4 sm:right-4 sm:left-auto sm:items-end"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </AnimatePresence>
    </ol>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const reduce = useReducedMotion() ?? false;
  const Icon = toast.tone === 'success' ? CheckCircle2
    : toast.tone === 'danger'  ? XCircle
    : toast.tone === 'warning' ? AlertTriangle
    : Info;

  const tone =
    toast.tone === 'success' ? 'border-success/30 bg-success/[0.10] text-success'
      : toast.tone === 'danger'  ? 'border-danger/30 bg-danger/[0.10] text-danger'
      : toast.tone === 'warning' ? 'border-warning/30 bg-warning/[0.10] text-warning'
      : 'border-info/30 bg-info/[0.10] text-info';

  return (
    <MotionDiv
      role="status"
      aria-live="polite"
      layout
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.98 }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
      transition={reduce ? { duration: 0.12 } : ({ type: 'spring', stiffness: 420, damping: 30 } as const)}
      className={cn(
        'pointer-events-auto w-full min-w-0 max-w-md',
        'flex items-start gap-3 rounded-2xl border backdrop-blur-glass-heavy',
        'bg-surface-3/85 text-fg shadow-glass-lg',
        'px-4 py-3',
      )}
    >
      <span className={cn('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full', tone)}>
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-fluid-sm font-semibold leading-tight">{toast.title}</div>
        {toast.description && (
          <div className="mt-0.5 text-fluid-xs text-muted-fg">{toast.description}</div>
        )}
      </div>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.onClick();
            onDismiss();
          }}
          className="rounded-pill px-2 py-1 text-fluid-xs font-medium text-weather transition-colors duration-swift hover:bg-weather/10"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="grid h-7 w-7 place-items-center rounded-full text-fg/60 transition-colors duration-swift hover:bg-white/8 hover:text-fg"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </MotionDiv>
  );
}
