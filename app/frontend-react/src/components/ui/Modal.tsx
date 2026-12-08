import { createContext, useContext, useId, useLayoutEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { BootstrapIcon } from '../BootstrapIcon';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  busy?: boolean;
  closeLabel?: string;
  className?: string;
  contentClassName?: string;
  initialFocusRef?: RefObject<HTMLElement>;
}

const ModalDepth = createContext(0);
const focusableSelector = [
  'a[href]', 'area[href]', 'button', 'input:not([type="hidden"])',
  'select', 'textarea', '[tabindex]', '[contenteditable="true"]',
].join(',');

type DialogEntry = {
  panel: HTMLDivElement;
  overlay: HTMLDivElement;
  depth: number;
  restoreFocus: HTMLElement | null;
};
const dialogs: DialogEntry[] = [];
let savedBodyStyles: { overflow: string; paddingRight: string } | undefined;

function topDialog() {
  return dialogs[dialogs.length - 1];
}

function focusableElements(panel: HTMLElement) {
  return Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector)).filter((element) =>
    element.tabIndex >= 0 && !element.matches(':disabled') &&
    !element.closest('[inert], [aria-hidden="true"]') && element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility !== 'hidden'
  );
}

function focusFirst(panel: HTMLDivElement) {
  (focusableElements(panel)[0] || panel).focus({ preventScroll: true });
}

/** A portalled, stack-aware dialog. All dismissal paths are disabled while busy. */
export function Modal(props: ModalProps) {
  if (!props.isOpen || typeof document === 'undefined') return null;
  return <OpenModal {...props} />;
}

function OpenModal({
  onClose, title, description, children, footer, busy = false,
  closeLabel = 'Закрыть', className = 'max-w-lg', contentClassName = '', initialFocusRef,
}: ModalProps) {
  const depth = useContext(ModalDepth);
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const entryRef = useRef<DialogEntry>();
  const openerRef = useRef<{ element: HTMLElement | null }>();
  const latest = useRef({ onClose, busy });
  latest.current = { onClose, busy };

  // Capture before the commit: React autoFocus runs before our layout effect.
  // Keep the original opener across StrictMode's effect setup/cleanup replay.
  if (!openerRef.current) {
    const existing = topDialog();
    openerRef.current = { element: existing && existing.depth > depth
      ? existing.restoreFocus
      : document.activeElement instanceof HTMLElement ? document.activeElement : null };
  }

  useLayoutEffect(() => {
    const panel = panelRef.current!;
    const overlay = overlayRef.current!;
    const entry: DialogEntry = { panel, overlay, depth, restoreFocus: openerRef.current!.element };
    entryRef.current = entry;

    if (dialogs.length === 0) {
      savedBodyStyles = { overflow: document.body.style.overflow, paddingRight: document.body.style.paddingRight };
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      if (scrollbarWidth > 0) {
        document.body.style.paddingRight = `${parseFloat(getComputedStyle(document.body).paddingRight) + scrollbarWidth}px`;
      }
      document.body.style.overflow = 'hidden';
    }
    dialogs.push(entry);
    // Depth also handles dialogs that mount together: child layout effects run first.
    dialogs.sort((a, b) => a.depth - b.depth);
    dialogs.forEach((dialog, index) => { dialog.overlay.style.zIndex = String(1000 + index * 10); });

    if (topDialog() === entry) {
      const initial = initialFocusRef?.current;
      if (initial && panel.contains(initial) && !initial.matches(':disabled')) initial.focus({ preventScroll: true });
      else if (!panel.contains(document.activeElement)) focusFirst(panel);
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (topDialog() !== entry || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!latest.current.busy) latest.current.onClose();
      } else if (event.key === 'Tab') {
        const elements = focusableElements(panel);
        const index = elements.indexOf(document.activeElement as HTMLElement);
        if (elements.length === 0) {
          event.preventDefault();
          panel.focus();
        } else if (event.shiftKey && index <= 0) {
          event.preventDefault();
          elements[elements.length - 1].focus();
        } else if (!event.shiftKey && (index === elements.length - 1 || index === -1)) {
          event.preventDefault();
          elements[0].focus();
        }
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      if (topDialog() !== entry || panel.contains(event.target as Node)) return;
      const targetPanel = event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-modal-depth]') : null;
      // A new child/sibling may autofocus before its layout effect registers it.
      // Let it keep focus; its own effect will take over the top-of-stack trap.
      if (targetPanel && Number(targetPanel.dataset.modalDepth) >= depth &&
        !dialogs.some((dialog) => dialog.panel === targetPanel)) return;
      focusFirst(panel);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      const wasTop = topDialog() === entry;
      // If a parent and child close in one commit, pass the original opener on.
      dialogs.forEach((dialog) => {
        if (dialog !== entry && dialog.restoreFocus && panel.contains(dialog.restoreFocus)) {
          dialog.restoreFocus = entry.restoreFocus;
        }
      });
      dialogs.splice(dialogs.indexOf(entry), 1);
      dialogs.forEach((dialog, index) => { dialog.overlay.style.zIndex = String(1000 + index * 10); });
      if (dialogs.length === 0 && savedBodyStyles) {
        document.body.style.overflow = savedBodyStyles.overflow;
        document.body.style.paddingRight = savedBodyStyles.paddingRight;
        savedBodyStyles = undefined;
      }
      if (wasTop) {
        // Wait until removed DOM nodes are gone before restoring focus.
        queueMicrotask(() => {
          const remaining = topDialog();
          const target = entry.restoreFocus;
          if (target?.isConnected && !target.matches(':disabled') &&
            (!remaining || remaining.panel.contains(target))) {
            target.focus({ preventScroll: true });
          } else if (remaining && !remaining.panel.contains(document.activeElement)) focusFirst(remaining.panel);
        });
      }
    };
  }, [depth, initialFocusRef]);

  return createPortal(
    <ModalDepth.Provider value={depth + 1}>
      <div
        ref={overlayRef}
        className="fixed inset-0 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center sm:p-6"
        onClick={(event) => {
          if (event.target === event.currentTarget && topDialog() === entryRef.current && !latest.current.busy) {
            latest.current.onClose();
          }
        }}
      >
        <div
          ref={panelRef}
          role="dialog"
          data-modal-depth={depth}
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          aria-busy={busy || undefined}
          tabIndex={-1}
          className={`flex max-h-[92vh] supports-[height:100dvh]:max-h-[92dvh] max-sm:!max-w-none w-full flex-col overflow-hidden rounded-t-[28px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl outline-none sm:rounded-[28px] ${className}`}
        >
          <div className="flex shrink-0 justify-center pt-2 sm:hidden" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-[var(--border)]" />
          </div>
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-semibold tracking-tight">{title}</h2>
              {description && <div id={descriptionId} className="mt-1 text-sm text-[var(--text-secondary)]">{description}</div>}
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label={closeLabel}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-secondary)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span aria-hidden="true"><BootstrapIcon name="x-lg" size={18} /></span>
            </button>
          </header>
          <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 ${contentClassName}`}>
            {children}
          </div>
          {footer && (
            <footer className="shrink-0 border-t border-[var(--border)] bg-[var(--surface-secondary)] px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
              {footer}
            </footer>
          )}
        </div>
      </div>
    </ModalDepth.Provider>,
    document.body,
  );
}
