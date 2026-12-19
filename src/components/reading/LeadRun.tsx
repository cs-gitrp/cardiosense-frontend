"use client";
/** Some real seconds of one lead. Switched on, a pen runs along it in real time; otherwise it is drawn once and rests.
 *  By default the strip fills its canvas (the demo list on /read). Given `at`, it is drawn at the scale and resting line
 *  it is told (the atlas, where every trace on the page shares one scale). */
import { useEffect, useRef } from "react";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { cssVar, useReducedMotion } from "@/components/see/hooks";
import type { Strip } from "./PaperTrace";

/** pps: px per second; ppv: px per millivolt; y0: the resting line. */
export type Scale = { pps: number; ppv: number; y0: number };

const fill = (s: Strip, w: number, h: number): Scale => {
  const secs = s.uv.length / s.fs, ppv = (7 * w) / (secs * 25);   // 7 mm per mV keeps tall beats inside the row
  return { pps: w / (secs * 25) * 25, ppv, y0: h / 2 + ((Math.max(...s.uv) + Math.min(...s.uv)) / 2 / 1000) * ppv };
};

export function LeadRun({ strip, on, flat = false, lazy = false, rest = 0, at, className }: {
  strip: Strip | undefined; on: boolean; /** fall to a flat line */ flat?: boolean; /** only hold a drawing while near the screen */ lazy?: boolean;
  /** seconds into a strip longer than its place where it rests, and where the pen first sets off */ rest?: number;
  at?: (canvas: HTMLCanvasElement) => Scale; className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null), reduced = useReducedMotion(), theme = usePrefsOptional()?.resolvedTheme;
  const amp = useRef(flat ? 0 : 1), near = useRef(!lazy), scale = useRef(at);
  scale.current = at;
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d"); if (!cv || !ctx || !strip) return;
    let raf = 0, last = 0; const t0 = performance.now(), goal = flat ? 0 : 1;
    const draw = (now: number) => {
      raf = 0;
      const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!w || !near.current) return;
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
      const dt = Math.min(50, now - (last || now)); last = now;
      amp.current = reduced || Math.abs(goal - amp.current) < 0.01 ? goal : amp.current + (goal - amp.current) * Math.min(1, dt / 85);
      const { pps, ppv, y0 } = scale.current?.(cv) ?? fill(strip, w, h), n = strip.uv.length, secs = n / strip.fs;
      const run = on && !reduced && !flat, seen = Math.min(secs, w / pps), long = secs * pps > w + 1 && !!cv.closest("[data-long]");
      const span = long ? secs : seen, r0 = long ? Math.max(0, Math.min(rest, secs - w / pps)) : 0, went = (now - t0) / 1000 + r0, t = run ? went % span : span;
      const off = !long ? 0 : run ? Math.max(went < span ? r0 * pps : 0, Math.min(t * pps - w * 0.7, span * pps - w)) : r0 * pps;   // a strip longer than its place slides under the pen
      const step = scale.current ? pps / strip.fs : w / (n - 1), x = (i: number) => i * step - off, y = (i: number) => y0 - (strip.uv[i] / 1000) * ppv * amp.current;
      const end = Math.min(n - 1, Math.ceil((w + off) / step)), head = run ? Math.min(n - 1, Math.floor((t / secs) * (n - 1))) : end;
      const ink = cssVar(cv, "--trace", "#241c1a"), pen = cssVar(cv, "--pen", "#cf4430");
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h); ctx.lineJoin = "round";
      const path = (a: number, b: number) => { ctx.beginPath(); for (let i = a; i <= b; i++) { if (i === a) ctx.moveTo(x(i), y(i)); else ctx.lineTo(x(i), y(i)); } ctx.stroke(); };
      ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.globalAlpha = run ? 0.3 : 0.85; path(0, end); ctx.globalAlpha = 1;
      if (run) { ctx.strokeStyle = ink; ctx.lineWidth = 2; path(0, head); ctx.fillStyle = pen; ctx.beginPath(); ctx.arc(x(head), y(head), 4.5, 0, 7); ctx.fill(); }
      if (run || amp.current !== goal) raf = requestAnimationFrame(draw);
    };
    const go = () => { if (!raf) draw(performance.now()); };
    go();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(go); ro?.observe(cv);
    const io = !lazy || typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => {
      near.current = e.isIntersecting;
      if (near.current) go(); else cv.width = cv.height = 0;   // far from the screen it gives its memory back
    }, { rootMargin: "500px 0px" });
    io?.observe(cv);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect(); };
  }, [strip, on, flat, lazy, rest, reduced, theme]);
  return <canvas ref={ref} aria-hidden className={className} />;
}
