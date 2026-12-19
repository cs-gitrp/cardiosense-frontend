"use client";
/** A segmented choice (radio group) with a sliding indicator. Arrow keys move the choice, as a radio group should. */
import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type Option<V extends string> = { value: V; label: React.ReactNode; hint?: string; icon?: React.ReactNode; srLabel?: string };

export function Segmented<V extends string>({ label, value, options, onChange, size = "md", className, iconOnly = false }: {
  label: string; value: V; options: Option<V>[]; onChange: (v: V) => void; size?: "sm" | "md"; className?: string; iconOnly?: boolean;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));

  useLayoutEffect(() => {
    const el = refs.current[idx];
    if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth });
  }, [idx, options.length]);

  function key(e: React.KeyboardEvent) {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (idx + d + options.length) % options.length;
    onChange(options[n].value);
    refs.current[n]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={key}
      className={cn("relative inline-flex items-center rounded-full p-[3px] shadow-[inset_0_0_0_1px_var(--line-strong)]", className)}
    >
      {pill && (
        <span
          aria-hidden
          className="absolute top-[3px] bottom-[3px] rounded-full bg-ink"
          style={{ transform: `translateX(${pill.x - 3}px)`, width: pill.w, left: 3, transition: "transform var(--t) var(--ease-spring), width var(--t) var(--ease-spring)" }}
        />
      )}
      {options.map((o, i) => {
        const on = i === idx;
        return (
          <button
            key={o.value}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            title={o.hint}
            aria-label={iconOnly ? o.srLabel ?? String(o.label) : undefined}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative z-[1] inline-flex items-center justify-center gap-1.5 rounded-full font-medium transition-colors",
              size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-[13px]",
              on ? "text-[var(--bg)]" : "text-ink-3 hover:text-ink",
            )}
          >
            {o.icon}
            {!iconOnly && o.label}
          </button>
        );
      })}
    </div>
  );
}
