"use client";
/** A real lead running across ECG paper at paper speed (25 mm/s, 10 mm/mV), the way the machine draws it: the pen moves,
 *  the old trace clears ahead of it. Used behind the drop zone and while a recording is being read. */
import { useEffect, useRef } from "react";
import { useReducedMotion, cssVar } from "@/components/see/hooks";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";

export type Strip = { lead: string; fs: number; uv: number[] };
let strips: Promise<Record<string, Strip>> | null = null;
/** Five real seconds of every demo ECG (public/home/demos.json). */
export function loadStrips() {
  strips ??= fetch("/home/demos.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Record<string, Strip>>; }).catch((e) => { strips = null; throw e; });
  return strips;
}

const MM = 5;   // CSS px per paper millimetre
export function PaperTrace({ name, quiet = false, base = 0.62, className }: { name: string; /** the line goes flat and waits */ quiet?: boolean; base?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), hush = useRef(quiet), reduced = useReducedMotion(), theme = usePrefsOptional()?.resolvedTheme;
  hush.current = quiet;
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d"); if (!cv || !ctx) return;
    let raf = 0, alive = true, seen = true, s: Strip | null = null, amp = 1, last = 0, t = 0;
    const frame = (now: number) => {
      raf = 0; if (!alive || !s) return;
      const dt = Math.min(50, now - (last || now)); last = now; t += dt / 1000;
      const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
      amp += ((hush.current ? 0 : 1) - amp) * Math.min(1, dt / 130);
      const pps = 25 * MM, sweep = w / pps + 0.6, y0 = h * base, n = s.uv.length, head = reduced ? w : (t % sweep) * pps, turn = Math.floor(t / sweep);
      const at = (sec: number) => y0 - (s!.uv[((Math.round(sec * s!.fs) % n) + n) % n] / 1000) * 10 * MM * amp;
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h); ctx.lineJoin = "round"; ctx.lineWidth = 2; ctx.strokeStyle = cssVar(cv, "--trace", "#241c1a");
      const run = (from: number, to: number, off: number) => { ctx.beginPath(); for (let x = from; x <= to; x += 1) { const y = at(x / pps + off); if (x === from) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); };
      run(0, Math.min(head, w), turn * sweep);
      if (!reduced) {
        if (turn > 0 && head + 46 < w) run(Math.ceil(head + 46), w, (turn - 1) * sweep);
        if (head <= w) { ctx.fillStyle = cssVar(cv, "--pen", "#cf4430"); ctx.beginPath(); ctx.arc(head, at(head / pps + turn * sweep), 5, 0, 7); ctx.fill(); }
        if (seen) raf = requestAnimationFrame(frame);
      }
    };
    const go = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
    loadStrips().then((all) => { s = all[name] ?? all.ptbxl00057_norm ?? null; go(); }).catch(() => { /* the paper stays blank */ });
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); }); io?.observe(cv);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(go); ro?.observe(cv);
    return () => { alive = false; cancelAnimationFrame(raf); io?.disconnect(); ro?.disconnect(); };
  }, [name, reduced, base, theme]);
  return <canvas ref={ref} aria-hidden className={className} />;
}
