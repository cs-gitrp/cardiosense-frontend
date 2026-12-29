"use client";
/** A small anchored panel (menu-like), closed by Escape, an outside click or moving focus away. Not a native select. */
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export function Popover({ trigger, label, children, align = "end", up = false }: {
  trigger: (p: { open: boolean; props: React.ButtonHTMLAttributes<HTMLButtonElement> }) => React.ReactNode;
  label: string; /** a function gets a way to close it, for a panel that ends with a choice */ children: React.ReactNode | ((close: () => void) => React.ReactNode); align?: "start" | "end"; /** opens above its button */ up?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | FocusEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("focusin", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      {trigger({ open, props: { "aria-expanded": open, "aria-controls": id, onClick: () => setOpen((o) => !o) } })}
      <div
        id={id}
        role="dialog"
        aria-label={label}
        hidden={!open}
        className={cn("absolute z-50 min-w-[240px] origin-top rounded border border-line bg-surface p-3 shadow-3",
          up ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]", align === "end" ? "right-0" : "left-0", open && "fade-in")}
      >
        {typeof children === "function" ? children(() => { setOpen(false); box.current?.querySelector("button")?.focus(); }) : children}
      </div>
    </div>
  );
}
