import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface TooltipProps {
  content: ReactNode;
  /** Use a focusable element (for example, a named button) as the trigger. */
  children: ReactElement<{ 'aria-describedby'?: string }>;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

/** Non-interactive help that works with a pointer, keyboard, or a touch toggle. */
export function Tooltip({ content, children, placement = 'top', className = '' }: TooltipProps) {
  const id = useId();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const open = Boolean(content) && !dismissed && (hovered || focused || pinned);

  const cancelHide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  };
  const enter = () => {
    cancelHide();
    setHovered(true);
    setDismissed(false);
  };
  const leave = () => {
    cancelHide();
    // The small delay lets the pointer cross the gap into the tooltip itself.
    hideTimer.current = setTimeout(() => setHovered(false), 120);
  };

  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const update = () => {
      if (!triggerRef.current || !tooltipRef.current) return;
      const anchor = triggerRef.current.getBoundingClientRect();
      const tip = tooltipRef.current.getBoundingClientRect();
      const gap = 8;
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      let side = placement;
      if (side === 'top' && anchor.top < tip.height + gap * 2) side = 'bottom';
      else if (side === 'bottom' && height - anchor.bottom < tip.height + gap * 2) side = 'top';
      else if (side === 'left' && anchor.left < tip.width + gap * 2) side = 'right';
      else if (side === 'right' && width - anchor.right < tip.width + gap * 2) side = 'left';
      let left = anchor.left + (anchor.width - tip.width) / 2;
      let top = side === 'bottom' ? anchor.bottom + gap : anchor.top - tip.height - gap;
      if (side === 'left' || side === 'right') {
        left = side === 'left' ? anchor.left - tip.width - gap : anchor.right + gap;
        top = anchor.top + (anchor.height - tip.height) / 2;
      }
      setPosition({
        left: Math.max(gap, Math.min(left, width - tip.width - gap)),
        top: Math.max(gap, Math.min(top, height - tip.height - gap)),
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : undefined;
    if (triggerRef.current) observer?.observe(triggerRef.current);
    if (tooltipRef.current) observer?.observe(tooltipRef.current);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      observer?.disconnect();
    };
  }, [open, placement, content]);

  useEffect(() => {
    if (!open) return;
    const dismiss = () => {
      setDismissed(true);
      setPinned(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!triggerRef.current?.contains(event.target as Node) && !tooltipRef.current?.contains(event.target as Node)) dismiss();
    };
    // Capture Escape before an enclosing dialog handles it.
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const describedBy = [children.props['aria-describedby'], open ? id : undefined].filter(Boolean).join(' ') || undefined;
  return (
    <>
      <span
        ref={triggerRef}
        className={`inline-flex max-w-full ${className}`}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'touch') { touchRef.current = false; enter(); }
        }}
        onPointerLeave={(event) => { if (event.pointerType !== 'touch') leave(); }}
        onPointerDown={(event) => {
          touchRef.current = event.pointerType === 'touch';
          if (touchRef.current) {
            setDismissed(false);
            setFocused(false);
            setHovered(false);
            setPinned((previous) => !previous);
          }
        }}
        onFocus={() => {
          if (!touchRef.current) { setFocused(true); setDismissed(false); }
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            cancelHide();
            touchRef.current = false;
            setFocused(false);
            setPinned(false);
            // Focus moving to a dialog or popup ends the trigger's hover session too.
            setHovered(false);
            setDismissed(true);
          }
        }}
        onKeyDown={(event) => {
          if (touchRef.current && event.key !== 'Escape' && event.key !== 'Tab') {
            setFocused(true);
            setDismissed(false);
          }
          touchRef.current = false;
        }}
      >
        {cloneElement(children, { 'aria-describedby': describedBy })}
      </span>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={tooltipRef}
          id={id}
          role="tooltip"
          onPointerEnter={enter}
          onPointerLeave={leave}
          className="fixed z-[10000] w-max max-w-[min(20rem,calc(100vw-1rem))] break-words rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-relaxed text-[var(--text)] shadow-lg"
          style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: position ? 'visible' : 'hidden' }}
        >
          {content}
        </div>,
        document.body,
      )}
    </>
  );
}
