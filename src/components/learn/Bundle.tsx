"use client";
/** Every heartbeat of the guide at once: 71 real traces laid over each other, lined up at the main spike. One after the
 *  other is inked by the pen and named; point at any line to pull it out. What a search leaves out fades from the bundle. */
import { useEffect, useRef, useState } from "react";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { cssVar, useReducedMotion } from "@/components/see/hooks";
import { nameFor } from "@/lib/cardiosense/findings/atlas";
import { IN_ORDER, type Beat } from "./beats";

const CODES = IN_ORDER.map((f) => f.code);
const DRAW = 1.15, HOLD = 0.75;   // seconds: a beat is inked at its own pace, then rests before the next

export function Bundle({ beats, shown, onOpen }: { beats: Record<string, Beat> | null; shown: Set<string>; onOpen: (code: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), reduced = useReducedMotion(), theme = usePrefsOptional()?.resolvedTheme;
  const [lit, setLit] = useState("NORM");
  const keep = useRef(shown), held = useRef<string | null>(null), nearest = useRef<(x: number, y: number) => string | null>(() => null), redraw = useRef<() => void>(() => {});
  keep.current = shown;
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d"); if (!cv || !ctx || !beats) return;
    const back = document.createElement("canvas"), bg = back.getContext("2d"); if (!bg) return;
    const codes = CODES.filter((c) => beats[c]), alpha: Record<string, number> = Object.fromEntries(codes.map((c) => [c, 1]));
    let raf = 0, last = 0, t = 0, now_ = "NORM", seen = true, stale = true, w = 0, h = 0, mm = 0, x0 = 0, y0 = 0;
    const X = (b: Beat, i: number) => x0 + ((i - b.r) / b.fs) * 25 * mm, Y = (v: number) => y0 - (v / 1000) * 10 * mm;
    const ends = (b: Beat) => [Math.max(0, Math.floor(b.r - (x0 / (25 * mm)) * b.fs)), Math.min(b.uv.length - 1, Math.ceil(b.r + ((w - x0) / (25 * mm)) * b.fs))];
    const trace = (g: CanvasRenderingContext2D, b: Beat, a: number, z: number) => { g.beginPath(); for (let i = a; i <= z; i++) { if (i === a) g.moveTo(X(b, i), Y(b.uv[i])); else g.lineTo(X(b, i), Y(b.uv[i])); } g.stroke(); };
    const size = () => {
      const d = Math.min(2, window.devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight; if (!w) return;
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = back.width = Math.round(w * d); cv.height = back.height = Math.round(h * d); stale = true; }
      ctx.setTransform(d, 0, 0, d, 0, 0); bg.setTransform(d, 0, 0, d, 0, 0); ctx.lineJoin = bg.lineJoin = "round";
      mm = h / 31; x0 = w * 0.36; y0 = h * 0.64;
    };
    const frame = (now: number) => {
      raf = 0; size(); if (!w) return;
      const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
      const ink = cssVar(cv, "--trace", "#241c1a"), pen = cssVar(cv, "--pen", "#cf4430"), dark = theme === "dark";
      for (const c of codes) { const goal = keep.current.has(c) ? 1 : 0.06; if (Math.abs(alpha[c] - goal) > 0.01) { alpha[c] = reduced ? goal : alpha[c] + (goal - alpha[c]) * Math.min(1, dt * 7); stale = true; } }
      if (stale) { bg.clearRect(0, 0, w, h); bg.strokeStyle = ink; bg.lineWidth = 1; for (const c of codes) { bg.globalAlpha = (dark ? 0.2 : 0.17) * alpha[c]; const [a, z] = ends(beats[c]); trace(bg, beats[c], a, z); } stale = false; }
      t += dt;
      const pool = codes.filter((c) => keep.current.has(c)), want = held.current;
      if (want && want !== now_) { now_ = want; t = 0; setLit(now_); }
      else if (pool.length && (!pool.includes(now_) || (!want && t > DRAW + HOLD && !reduced))) { now_ = pool[(Math.max(0, pool.indexOf(now_)) + (pool.includes(now_) ? 1 : 0)) % pool.length]; t = 0; setLit(now_); }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(back, 0, 0); size();
      const b = beats[now_];
      if (b && pool.length) {
        const [a, z] = ends(b), k = reduced || want ? 1 : Math.min(1, t / DRAW), head = Math.round(a + (z - a) * k);
        ctx.strokeStyle = ink; ctx.lineWidth = 2.6; trace(ctx, b, a, head);
        if (k < 1) { ctx.fillStyle = pen; ctx.beginPath(); ctx.arc(X(b, head), Y(b.uv[head]), 6, 0, 7); ctx.fill(); }
      }
      if (seen && !reduced) raf = requestAnimationFrame(frame);
    };
    const go = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
    nearest.current = (px, py) => {
      let best: string | null = null, gap = 46;
      for (const c of codes) { if (!keep.current.has(c)) continue; const b = beats[c], i = Math.round(b.r + ((px - x0) / (25 * mm)) * b.fs); for (let j = i - 1; j <= i + 1; j++) { const v = b.uv[j]; if (v === undefined) continue; const g = Math.abs(Y(v) - py); if (g < gap) { gap = g; best = c; } } }
      return best;
    };
    redraw.current = go; go();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(go); ro?.observe(cv);
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); }); io?.observe(cv);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect(); };
  }, [beats, reduced, theme]);
  useEffect(() => { redraw.current(); }, [shown]);   // with motion off there is no loop running to notice a search

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== "mouse") return;
    const b = e.currentTarget.getBoundingClientRect();
    held.current = nearest.current(e.clientX - b.left, e.clientY - b.top); redraw.current();
  };
  return (
    <div className="lx-bundle" aria-hidden>
      <canvas ref={ref} onPointerMove={point} onPointerLeave={() => { held.current = null; }} onClick={() => { if (shown.size) onOpen(held.current ?? lit); }} />
      <p key={lit}>{beats && shown.size ? nameFor(lit) : ""}</p>
    </div>
  );
}
