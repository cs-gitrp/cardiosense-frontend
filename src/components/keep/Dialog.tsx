"use client";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n/useT";
import { cn } from "@/lib/utils";
import "./keep.css";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** A sheet of paper over the page (from the bottom edge on a phone). Escape and the backdrop close it, Tab stays
 *  inside, and focus goes back where it came from. */
export function Dialog({ title, onClose, children, className }: {
  title: string; onClose: () => void; children: React.ReactNode; className?: string;
}) {
  const t = useT();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = box.current;
    const first = el?.querySelector<HTMLElement>("[data-autofocus]") ?? el?.querySelectorAll<HTMLElement>(FOCUSABLE)[1] ?? el;
    first?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close.current(); return; }
      if (e.key !== "Tab" || !el) return;
      const list = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!list.length) return;
      const a = list[0], z = list[list.length - 1], at = document.activeElement;
      if (e.shiftKey && (at === a || at === el)) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && at === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", key);
    // the page behind must not scroll, nor jump sideways when its scrollbar goes
    const { overflow, paddingRight } = document.body.style, bar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div className="kp-veil" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className={cn("kp-dialog", className)}>
        <div className="kp-dialog-head">
          <h2 id={id}>{title}</h2>
          <button type="button" onClick={onClose} className="kp-x" aria-label={t("keep.close")}><X size={19} aria-hidden /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
