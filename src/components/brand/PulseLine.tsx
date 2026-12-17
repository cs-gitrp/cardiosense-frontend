"use client";
/**
 * The pulse line: the thread that runs through CardioSense. One heartbeat (P, QRS, T) on a baseline.
 *   draw:   draws itself in once
 *   loop:   travels like a monitor sweep (used while something is working)
 *   flat:   settles into a calm flat line (used for "can't tell" and quiet states)
 * Reduced motion: a still, complete line.
 */
import { useId } from "react";

type Mode = "draw" | "loop" | "flat" | "still";

const BEAT = "M0 20h26l3-4 3 4h4l3-14 4 26 3-12h6l4-6 4 6h40";

export function PulseLine({ mode = "still", className = "", stroke = "var(--heart)", width = 2, beats = 1 }: {
  mode?: Mode; className?: string; stroke?: string; width?: number; beats?: number;
}) {
  const id = useId();
  const w = 100 * beats;
  const d = mode === "flat" ? `M0 20h${w}` : Array.from({ length: beats }, (_, i) => BEAT.replace(/^M0/, `M${i * 100}`)).join(" ");
  return (
    <svg viewBox={`0 0 ${w} 40`} preserveAspectRatio="none" className={className} aria-hidden>
      {mode === "loop" && (
        <defs>
          <linearGradient id={`fade-${id}`} x1="0" x2="1">
            <stop offset="0" stopColor={stroke} stopOpacity="0" />
            <stop offset="0.55" stopColor={stroke} stopOpacity="1" />
            <stop offset="1" stopColor={stroke} stopOpacity="1" />
          </linearGradient>
        </defs>
      )}
      <path
        d={d}
        fill="none"
        stroke={mode === "loop" ? `url(#fade-${id})` : stroke}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        pathLength={100}
        style={
          mode === "draw"
            ? { strokeDasharray: 100, animation: "draw-in 1.2s var(--ease-out) both", ["--len" as string]: 100 }
            : mode === "loop"
              ? { strokeDasharray: "60 40", animation: "trace 1.6s linear infinite" }
              : mode === "flat"
                ? { transition: "d var(--t-slow) var(--ease-spring)" }
                : undefined
        }
      />
    </svg>
  );
}
