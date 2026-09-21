import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

// A card that opens under whatever it wraps, on hover or keyboard focus,
// after a short pause so sweeping the mouse across a row does not flicker.
// It is rendered on a portal at a fixed position so no scroll container or
// table cell can clip it, and it flips above the anchor when the viewport
// below is too short.
export function HoverCard({ children, card, delay = 120, className }: { children: ReactNode; card: ReactNode; delay?: number; className?: string }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean }>({ left: 0, top: 0, above: false });

  const show = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const above = window.innerHeight - r.bottom < 300 && r.top > 300;
      setPos({ left: Math.min(Math.max(8, r.left), window.innerWidth - 392), top: above ? r.top - 6 : r.bottom + 6, above });
      setOpen(true);
    }, delay);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <span ref={anchor} className={className} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      {children}
      {open &&
        createPortal(
          <div
            role="tooltip"
            className="fixed z-50 w-96 rounded-md border border-border-strong bg-surface p-3 text-xs shadow-xl"
            style={{ left: pos.left, top: pos.top, transform: pos.above ? "translateY(-100%)" : undefined }}
            onMouseEnter={() => window.clearTimeout(timer.current)}
            onMouseLeave={hide}
          >
            {card}
          </div>,
          document.body,
        )}
    </span>
  );
}
