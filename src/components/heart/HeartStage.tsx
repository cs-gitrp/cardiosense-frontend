"use client";
/** The home page's line-drawn heart, beating on one person's own recording: the parts light up when this reading's
 *  timings (and its likely conduction findings) say they do, and the coral line is the recording's own electrical
 *  loop. An illustration of shape, driven by measured time. Drag it, or use the arrow keys, to walk around it. */
import { useEffect, useRef } from "react";
import "./heart.css";
import { heartStateAt, type BeatTimings, type HeartPlan, type SeeData } from "@/lib/see";
import type { Beat } from "@/components/home/beat";
import { sstep } from "@/components/home/beat";
import { Camera, ContourHeart, drawLoop, type Pen, type WorldData } from "@/components/home/world";
import { useReducedMotion, cssVar } from "@/components/see/hooks";
import type { BeatClock } from "@/components/see/clock";
import { cn } from "@/lib/utils";

type Ok = Extract<SeeData, { ok: true }>;

let world: Promise<WorldData> | null = null;
/** The baked contour heart (200 KB), fetched once per visit. */
export function loadWorld(): Promise<WorldData> {
  world ??= fetch("/home/world.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<WorldData>; }).catch((e) => { world = null; throw e; });
  return world;
}

/** Where the heart is at `ms` from the R peak, from this reading's own plan. */
export function beatFrom(d: Ok, ms: number, plan: HeartPlan = d.plan): Beat {
  const s = heartStateAt(plan, ms), t = d.timings;
  const sinus = plan.atria === "sinus" && !!(plan.spans.ra || plan.spans.la);
  return {
    d1: ms, d2: ms, key: ms < t.qrsOn ? "pr" : ms <= t.qrsOff ? "qrs" : ms <= t.tOff ? "stt" : "rest", beatIdx: 0,
    // the squeeze follows the electricity; fibrillating atria only shiver
    atria: sinus && t.pOn !== null ? sstep(t.pOn + 40, t.pOn + 120, ms) * (1 - sstep(t.qrsOn - 10, t.qrsOn + 70, ms)) : 0.12 * Math.max(s.ra, s.la),
    vent: sstep(t.qrsOn + 30, t.qrsOff + 90, ms) * (1 - sstep(t.tOff - 80, t.tOff + 70, ms)),
    act: { ra: Math.max(s.ra, s.sa * 0.6), la: s.la, av: Math.max(s.av, s.his), rv: Math.max(s.rv, s.rbb * 0.5), lv: Math.max(s.lv, s.lbb * 0.5, s.septum * 0.5), ao: 0, pa: 0, svc: 0 },
  };
}

/** A heart whose chambers keep separate time (second-degree block): the upper ones follow their own last signal, the
 *  lower ones their own last beat. */
export function beatApart(d: Ok, upper: { ms: number; plan: HeartPlan; t: BeatTimings } | null, lower: { ms: number; plan: HeartPlan } | null): Beat {
  const v = beatFrom(d, lower?.ms ?? d.mb.postMs, lower?.plan ?? d.plan), s = upper && heartStateAt(upper.plan, upper.ms), on = upper?.t.pOn ?? 0;
  return {
    ...v,
    atria: upper ? sstep(on + 40, on + 120, upper.ms) * (1 - sstep(on + 210, on + 320, upper.ms)) : 0,
    act: { ...v.act, ra: s ? Math.max(s.ra, s.sa * 0.6) : 0, la: s ? s.la : 0, av: s ? s.av : 0 },
  };
}

export function HeartStage({ data, clock, label, className, size = 1, autoTurn = true, loop = true, heart: ink = 1, planAt, beatAt }: {
  data: Ok; clock: BeatClock; label: string; className?: string; size?: number; autoTurn?: boolean; loop?: boolean;
  /** how strongly the heart is drawn, 0 to 1 */ heart?: number;
  /** the plan of the beat being drawn, when beats differ (an early one starts elsewhere) */ planAt?: () => HeartPlan;
  /** the whole beat, when its two halves keep separate time */ beatAt?: () => Beat;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const look = useRef({ ink, planAt, beatAt });
  look.current = { ink, planAt, beatAt };
  const view = useRef({ yaw: -0.5, pitch: 0.3, vy: 0, vp: 0, held: false });

  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    let heart: ContourHeart | null = null, raf = 0, alive = true, seen = true, W = 0, H = 0, dpr = 1, born = 0, slow = 0, detail = 1;
    const cam = new Camera(); cam.fov = 26;
    const v = data.vcg, fs = data.mb.fs, n = v ? v.x.length : 0;
    const arr = v ? { x: Float32Array.from(v.x), y: Float32Array.from(v.y), z: Float32Array.from(v.z), n } : null;
    const span = (n / fs) * 1000, k = data.loop ? Math.min(2.2, Math.max(0.5, 1.5 / Math.max(0.1, data.loop.qrsPeakMv))) : 1;
    let pen: Pen | null = null, penTheme = "";
    const readPen = (): Pen => {
      const th = cv.closest(".night") ? "dark" : document.documentElement.getAttribute("data-theme") ?? "light";
      if (pen && penTheme === th) return pen;
      penTheme = th;
      const c = (name: string, f: string) => cssVar(cv, name, f);
      pen = { ctx, ink: c("--ink", "#241c1a"), accent: c("--pen", "#cf4430"), faint: c("--surface", "#fcf6f3"), dpr, flesh: c("--flesh", "#d4472f"), vessel: c("--vessel", "#7180b6"), artery: c("--artery", "#e28f78"), spark: c("--spark", "#ffb25e"), glow: th === "dark" };
      return pen;
    };
    const measure = () => {
      const r = cv.getBoundingClientRect(), d = Math.min(1.75, window.devicePixelRatio || 1), w = Math.round(r.width), h = Math.round(r.height);
      if (w === W && h === H && d === dpr) return;
      W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    };
    let last = 0;
    const frame = (now: number) => {
      raf = 0;
      if (!alive) return;
      const dt = Math.min(50, now - (last || now)); last = now;
      measure();
      if (heart && W && H) {
        const s = view.current;
        if (!s.held) { s.yaw += s.vy; s.pitch += s.vp; s.vy *= 0.94; s.vp *= 0.94; if (autoTurn && !reduced) s.yaw += dt * 0.00009; }
        s.pitch = Math.max(-1.2, Math.min(1.35, s.pitch));
        const dist = (9.2 / (size * (W < 520 ? 1.3 : 1))) * Math.max(1, 1.02 / Math.max(0.2, W / H));
        cam.w = W; cam.h = H; cam.cx = 0.5; cam.cy = 0.5;
        cam.eye = [Math.sin(s.yaw) * Math.cos(s.pitch) * dist, Math.sin(s.pitch) * dist, Math.cos(s.yaw) * Math.cos(s.pitch) * dist]; cam.update();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
        const t0 = performance.now(), ms = clock.get(), P = readPen(); if (!born) born = now;
        const a = reduced ? 1 : sstep(0, 900, now - born);
        heart.draw(P, cam, look.current.beatAt?.() ?? beatFrom(data, ms, look.current.planAt?.()), { at: [0, 0, 0], scale: 1, alpha: a * look.current.ink }, detail);
        if (arr && loop) { const to = ms - clock.start; drawLoop(P, cam, arr, fs, 0, Math.max(1, to), -(span - to), { at: [0, 0, 0], scale: k * (look.current.ink < 0.5 ? 1.8 : 1), alpha: a }); }
        // a slow machine gets fewer lines, never a slower page
        slow = slow * 0.9 + (performance.now() - t0) * 0.1; if (slow > 9 && detail === 1) detail = 0.6;
      }
      if (seen && !reduced) raf = requestAnimationFrame(frame);
    };
    const kick = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
    loadWorld().then((w) => { if (alive) { heart = new ContourHeart(w); kick(); } }).catch(() => { /* the page reads without it */ });
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) kick(); });
    io?.observe(cv);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(kick); ro?.observe(cv);
    const off = clock.subscribe(() => { if (reduced) kick(); });
    const mo = new MutationObserver(kick); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const redraw = () => kick(); cv.addEventListener("cs-redraw", redraw);
    return () => { alive = false; cancelAnimationFrame(raf); io?.disconnect(); ro?.disconnect(); mo.disconnect(); off(); cv.removeEventListener("cs-redraw", redraw); };
  }, [data, clock, reduced, size, autoTurn, loop]);

  const nudge = () => ref.current?.dispatchEvent(new Event("cs-redraw"));
  const from = useRef<{ x: number; y: number } | null>(null);
  return (
    <canvas
      ref={ref} role="img" aria-label={label} tabIndex={0}
      className={cn("cs-heart", className)}
      onPointerDown={(e) => { from.current = { x: e.clientX, y: e.clientY }; view.current.held = true; view.current.vy = view.current.vp = 0; e.currentTarget.setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => {
        const f = from.current; if (!f) return; const s = view.current, dx = (e.clientX - f.x) * -0.0075, dy = (e.clientY - f.y) * 0.006;
        s.yaw += dx; s.pitch += dy; s.vy = dx * 0.6; s.vp = dy * 0.6; from.current = { x: e.clientX, y: e.clientY }; nudge();
      }}
      onPointerUp={() => { from.current = null; view.current.held = false; }}
      onPointerCancel={() => { from.current = null; view.current.held = false; }}
      onKeyDown={(e) => {
        const d = { ArrowLeft: [0.2, 0], ArrowRight: [-0.2, 0], ArrowUp: [0, 0.15], ArrowDown: [0, -0.15] }[e.key]; if (!d) return;
        e.preventDefault(); view.current.yaw += d[0]; view.current.pitch += d[1]; nudge();
      }}
    />
  );
}
