'use client';

import { AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  useCallback, useEffect, useId, useRef,
  type KeyboardEvent, type ReactNode,
} from 'react';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

/** Shared spring (Aurora Deep motion language — mirrors the iteration-1 cards'
 *  `springSoft`, tuned slightly stiffer so a full-size sheet still settles
 *  quickly without overshooting its edge off-screen). */
const sheetSpring = { type: 'spring', stiffness: 320, damping: 30, mass: 0.7 } as const;

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  /** Where the sheet attaches.  `center` for desktop modals, `bottom` for mobile drawers. */
  position?: 'center' | 'bottom' | 'right';
  /** Accessible title — required by ARIA spec for role=dialog */
  title: string;
  /** Show a visible title bar with the title + close button.  Default true. */
  showHeader?: boolean;
  /** Sub-title shown below the title (optional) */
  description?: string;
  /** Override the close button label (a11y) */
  closeLabel?: string;
  /** Disable closing on backdrop click (useful for confirm dialogs) */
  dismissOnBackdrop?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Sheet — accessible modal dialog.
 *
 * Features
 * --------
 *   - Focus trap (tab cycles within the dialog only)
 *   - Restores focus to the previously-focused element on close
 *   - ESC to close
 *   - Backdrop click to close (opt-out via `dismissOnBackdrop={false}`)
 *   - Locks body scroll while open
 *   - role=dialog + aria-labelledby/-describedby for screen readers
 *   - Respects prefers-reduced-motion: the springy slide/scale collapses to a
 *     plain cross-fade via the local `useReducedMotion()` check
 *   - Adapts position: bottom-drawer on phones, centered card on desktop
 */
export function Sheet({
  open,
  onClose,
  position = 'center',
  title,
  showHeader = true,
  description,
  closeLabel = 'Close',
  dismissOnBackdrop = true,
  className,
  children,
}: SheetProps) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);
  const reduce = useReducedMotion() ?? false;

  // Restore focus to the previously-focused element on close
  useEffect(() => {
    if (open) lastFocused.current = document.activeElement as HTMLElement | null;
    else if (lastFocused.current) lastFocused.current.focus({ preventScroll: true });
  }, [open]);

  // Body scroll lock
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  // Focus the first focusable element when opened
  useEffect(() => {
    if (!open || !panelRef.current) return;
    const focusables = panelRef.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
    );
    focusables[0]?.focus();
  }, [open]);

  const handleKey = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const list = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => !el.hasAttribute('aria-hidden'));
        const first = list[0];
        const last = list[list.length - 1];
        if (!first || !last) return;
        const current = document.activeElement as HTMLElement;
        if (e.shiftKey && current === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && current === last) { e.preventDefault(); first.focus(); }
      }
    },
    [onClose],
  );

  const panelClass =
    position === 'bottom'
      ? 'inset-x-0 bottom-0 mx-auto w-full max-w-xl rounded-t-2xl sm:bottom-auto sm:inset-x-auto sm:top-1/2 sm:-translate-y-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:rounded-2xl sm:max-w-lg'
      : position === 'right'
      ? 'right-0 top-0 h-full w-full max-w-md rounded-l-2xl'
      : 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg rounded-2xl';

  // When reduced motion is requested we collapse every variant to a plain
  // cross-fade — no slide / scale — and skip the spring for a quick tween.
  const enterAnim = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : position === 'bottom'
      ? { initial: { y: 40, opacity: 0 }, animate: { y: 0, opacity: 1 }, exit: { y: 40, opacity: 0 } }
      : position === 'right'
      ? { initial: { x: 40, opacity: 0 }, animate: { x: 0, opacity: 1 }, exit: { x: 40, opacity: 0 } }
      : { initial: { y: -16, scale: 0.96, opacity: 0 }, animate: { y: 0, scale: 1, opacity: 1 }, exit: { y: -8, scale: 0.98, opacity: 0 } };

  // Spring for the panel; a short tween when reduced (springs ignore duration).
  const panelTransition = reduce
    ? ({ duration: 0.12, ease: [0.22, 1, 0.36, 1] } as const)
    : sheetSpring;

  return (
    <AnimatePresence>
      {open && (
        <>
          <MotionDiv
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0.12 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={dismissOnBackdrop ? onClose : undefined}
            className="fixed inset-0 z-40 bg-bg/70 backdrop-blur-glass-subtle"
            aria-hidden="true"
          />
          <MotionDiv
            {...enterAnim}
            transition={panelTransition}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            onKeyDown={handleKey}
            ref={panelRef}
            className={cn(
              'fixed z-50 glass-heavy text-fg',
              'max-h-[88vh] overflow-hidden',
              panelClass,
              className,
            )}
          >
            {showHeader && (
              <div className="flex items-start justify-between gap-4 border-b border-white/8 px-5 py-4">
                <div className="min-w-0">
                  <h2 id={titleId} className="text-lg font-semibold tracking-tight">
                    {title}
                  </h2>
                  {description && (
                    <p id={descId} className="mt-1 text-sm text-muted-fg">
                      {description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={closeLabel}
                  className="grid h-8 w-8 place-items-center rounded-full text-fg/70 hover:bg-white/8 hover:text-fg transition-colors duration-swift"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path d="M6 6l12 12M6 18L18 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            )}
            {!showHeader && (
              // Visually-hidden title preserves a11y when caller renders custom chrome
              <h2 id={titleId} className="sr-only">{title}</h2>
            )}
            <div className="max-h-[calc(88vh-4rem)] overflow-y-auto scrollbar-soft">
              {children}
            </div>
          </MotionDiv>
        </>
      )}
    </AnimatePresence>
  );
}
