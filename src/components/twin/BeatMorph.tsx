"use client";
/** One lead of two median beats on ECG paper (true shape: 25 mm/s and 10 mm/mV), morphing between them. */
import { useEffect, useId, useRef, useState } from "react";
import type { Span, Twin, TwinSegment } from "./types";

const FROM_MS = -320, TO_MS = 560;
const MM_PER_MS = 0.025, MM_PER_MV = 10;
const WIDTH = (TO_MS - FROM_MS) * MM_PER_MS;
const MORPH_MS = 700;

/** 0 = you, 1 = the twin; eases to `target`, and turns round from wherever it is when asked again. */
export function useMorph(target: 0 | 1, still: boolean): number {
  const [t, setT] = useState<number>(target);
  const now = useRef<number>(target);
  useEffect(() => {
    if (still || now.current === target) {
      now.current = target;
      setT(target);
      return;
    }
    const from = now.current;
    const span = MORPH_MS * Math.abs(target - from);
    let start: number | null = null, id = 0;
    const tick = (ts: number) => {
      start ??= ts;
      const k = Math.min(1, (ts - start) / span);
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      now.current = k === 1 ? target : from + (target - from) * e;
      setT(now.current);
      if (k < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [target, still]);
  return t;
}

type Track = (number | null)[];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function tracePath(a: Track, b: Track, t: number, fs: number, t0: number, top: number): string {
  let d = "", pen = false;
  for (let i = 0; i < a.length; i++) {
    const msAt = ((i - t0) * 1000) / fs;
    if (msAt < FROM_MS || msAt > TO_MS) continue;
    const u = a[i], v = b[i];
    if (u == null || v == null) { pen = false; continue; }
    d += `${pen ? "L" : "M"}${((msAt - FROM_MS) * MM_PER_MS).toFixed(2)} ${((top - mix(u, v, t)) * MM_PER_MV).toFixed(2)}`;
    pen = true;
  }
  return d;
}

/** Whole half-millivolts around both beats, at least 1.5 mV tall, so both fit and the scale does not jump mid-morph. */
export function range(a: Track, b: Track): { top: number; bottom: number } {
  let lo = -0.5, hi = 1;
  for (const s of [a, b]) for (const v of s) if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return { top: Math.ceil(hi * 2 + 0.4) / 2, bottom: Math.floor(lo * 2 - 0.4) / 2 };
}

export function spanAt(s: TwinSegment, t: number): Span {
  const a = s.you_ms ?? s.twin_ms, b = s.twin_ms ?? s.you_ms;
  return a && b ? [mix(a[0], b[0], t), mix(a[1], b[1], t)] : null;
}

export interface BeatMorphProps {
  beat: NonNullable<Twin["beat"]>;
  leadIndex: number;
  /** 0 = you, 1 = the twin, between = mid-morph */
  t: number;
  /** segments to mark on this lead */
  marks: TwinSegment[];
  label: string;
  /** draw the other beat faintly behind (off in the still side-by-side) */
  ghost?: boolean;
}

export function BeatMorph({ beat, leadIndex, t, marks, label, ghost = true }: BeatMorphProps) {
  const grid = useId();
  const you = beat.you[leadIndex], twin = beat.twin[leadIndex];
  if (!you || !twin) return null;
  const { top, bottom } = range(you, twin);
  const h = (top - bottom) * MM_PER_MV;
  const x = (v: number) => (Math.min(TO_MS, Math.max(FROM_MS, v)) - FROM_MS) * MM_PER_MS;
  const path = (k: number) => tracePath(you, twin, k, beat.fs, beat.t0_index, top);
  return (
    <svg viewBox={`0 0 ${WIDTH} ${h}`} role="img" aria-label={label} className="block max-h-[420px] w-full"
      style={{ background: "var(--paper)" }} data-testid="twin-trace" data-t={t.toFixed(3)}>
      <defs>
        <pattern id={grid} width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M1 0V5M2 0V5M3 0V5M4 0V5M0 1H5M0 2H5M0 3H5M0 4H5" stroke="var(--grid-minor)" strokeWidth="0.08" />
          <path d="M0 0V5M0 0H5" stroke="var(--grid-major)" strokeWidth="0.14" />
        </pattern>
      </defs>
      <rect width={WIDTH} height={h} fill={`url(#${grid})`} />
      {marks.map((s) => {
        const at = spanAt(s, t);
        if (!at) return null;
        const a = x(at[0]), b = x(at[1]);
        return (
          <g key={s.id} data-testid={`twin-mark-${s.id}`}>
            <rect x={a} y="0" width={Math.max(0.4, b - a)} height={h} fill="var(--unsure-soft)" opacity="0.8" />
            <path d={`M${a} 0V${h}M${b} 0V${h}`} stroke="var(--unsure-mark)" strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
      {ghost && (
        <path d={path(t < 0.5 ? 1 : 0)} fill="none" stroke="var(--ink-3)" strokeWidth="1.25" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      )}
      <path d={path(t)} fill="none" stroke={t < 0.5 ? "var(--trace)" : "var(--ok)"} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
