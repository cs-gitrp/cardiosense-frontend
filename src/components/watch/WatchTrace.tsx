"use client";
import { useEffect, useRef, useState } from "react";
import type { WatchBeat } from "@/lib/watch/types";

/** Paper scale: 25 mm/s, 10 mm/mV, drawn in an SVG whose units are millimetres. */
export const SPEED = 25;
export const GAIN = 10;
export const HEIGHT = 36;
export const BASE = 23;
const MARK_Y = 4.2;

const f = (n: number) => Math.round(n * 100) / 100;

/** The SVG path of `values` from t0 to t1 s; gaps (null) lift the pen. Values past the row are clipped to it. */
export function tracePath(values: readonly (number | null)[], fs: number, t0: number, t1: number): string {
  const i0 = Math.max(0, Math.floor(t0 * fs));
  const i1 = Math.min(values.length, Math.ceil(t1 * fs));
  let d = "";
  let pen = false;
  for (let i = i0; i < i1; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) { pen = false; continue; }
    const y = Math.max(0.5, Math.min(HEIGHT - 0.5, BASE - v * GAIN));
    d += `${pen ? "L" : "M"}${f((i / fs - t0) * SPEED)} ${f(y)}`;
    pen = true;
  }
  return d;
}

function useRowSeconds(narrow: number, wide: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [sec, setSec] = useState(wide);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setSec(e.contentRect.width < 560 ? narrow : wide));
    ro.observe(el);
    return () => ro.disconnect();
  }, [narrow, wide]);
  return { ref, sec };
}

export interface TraceProps {
  values: readonly (number | null)[];
  fs: number;
  /** Seconds to draw (default: all of it). */
  seconds?: number;
  beats?: WatchBeat[];
  noise?: { start_s: number; end_s: number }[];
  /** Seconds per row on a phone and on a wider screen. */
  rows?: [number, number];
  label: string;
  rowLabel?: (a: number, b: number) => string;
  className?: string;
}

/** A single-lead strip on ECG paper, cut into rows, with each beat marked and the noisy parts shaded. */
export function Trace({ values, fs, seconds, beats = [], noise = [], rows = [5, 10], label, rowLabel, className }: TraceProps) {
  const total = Math.min(seconds ?? values.length / fs, values.length / fs);
  const { ref, sec } = useRowSeconds(rows[0], rows[1]);
  const n = Math.max(1, Math.ceil(total / sec - 1e-6));
  const W = sec * SPEED;
  const minor: string[] = [];
  const major: string[] = [];
  for (let x = 0; x <= W; x += 1) (x % 5 === 0 ? major : minor).push(`M${x} 0V${HEIGHT}`);
  for (let y = 1; y <= HEIGHT; y += 1) ((BASE - y) % 5 === 0 ? major : minor).push(`M0 ${y}H${W}`);
  const grid = { minor: minor.join(""), major: major.join("") };

  return (
    <div ref={ref} role="img" aria-label={label} className={className} data-trace>
      {Array.from({ length: n }, (_, r) => {
        const t0 = r * sec, t1 = Math.min(total, t0 + sec);
        const w = (t1 - t0) * SPEED;
        const mine = beats.filter((b) => b.t >= t0 && b.t < t1);
        return (
          <div key={`${sec}-${r}`} className="relative" aria-hidden>
            {rowLabel && n > 1 && <span className="label-mono absolute right-1 top-0.5 !text-xs">{rowLabel(Math.round(t0), Math.round(t1))}</span>}
            <svg viewBox={`0 0 ${W} ${HEIGHT}`} className="block h-auto w-full" preserveAspectRatio="xMinYMin meet" data-row={r}>
              <rect width={w} height={HEIGHT} fill="var(--paper)" />
              <path d={grid.minor} stroke="var(--grid-minor)" strokeWidth={0.12} fill="none" />
              <path d={grid.major} stroke="var(--grid-major)" strokeWidth={0.25} fill="none" />
              {noise.filter((s) => s.end_s > t0 && s.start_s < t1).map((s, i) => (
                <rect key={i} data-noise x={(Math.max(s.start_s, t0) - t0) * SPEED} y={0} width={(Math.min(s.end_s, t1) - Math.max(s.start_s, t0)) * SPEED} height={HEIGHT}
                  fill="var(--ink-3)" opacity={0.16} />
              ))}
              <path d={tracePath(values, fs, t0, t1)} stroke="var(--trace)" strokeWidth={0.32} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              {mine.map((b, i) => {
                const x = (b.t - t0) * SPEED;
                if (b.class === "N") return <path key={i} data-beat="N" d={`M${f(x)} ${MARK_Y - 1.2}V${MARK_Y + 1.2}`} stroke="var(--ink-3)" strokeWidth={0.35} />;
                return (
                  <g key={i} data-beat={b.class}>
                    <path d={`M${f(x)} ${MARK_Y + 2.6}V${BASE - 13}`} stroke="var(--unsure-mark)" strokeWidth={0.3} strokeDasharray="0.8 0.8" />
                    <circle cx={f(x)} cy={MARK_Y} r={2.7} fill="var(--unsure-soft)" stroke="var(--unsure-mark)" strokeWidth={0.35} />
                    <text x={f(x)} y={MARK_Y + 1.25} textAnchor="middle" fontSize={3.6} fontWeight={700} fill="var(--ink)" fontFamily="var(--font-hm), ui-monospace, monospace">{b.class}</text>
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })}
    </div>
  );
}
