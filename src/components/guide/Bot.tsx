"use client";
/** CardioBot itself: the CardioSense mark, awake. The sphere is a face, the heartbeat inside it is its mouth. It watches
 *  your pointer, blinks, leans in while you type, looks up while it thinks and speaks with its beat. When something is
 *  serious it holds still. Left alone for a while, it dozes. Drawn as one small SVG; nothing here carries information that
 *  the words beside it don't. */
import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/components/see/hooks";
import { cn } from "@/lib/utils";

export type Mood = "idle" | "listen" | "think" | "talk" | "no" | "care";

type S = { v: number; vel: number };
const sp = (v = 0): S => ({ v, vel: 0 });
const go = (s: S, to: number, k: number, c: number, dt: number) => { s.vel += (-k * (s.v - to) - c * s.vel) * dt; s.v += s.vel * dt; };

/** One heartbeat along the mouth, x in milliseconds-like units from its spike. */
const beat = (x: number) => 0.16 * Math.exp(-(((x + 0.34) / 0.09) ** 2)) - 0.14 * Math.exp(-(((x + 0.07) / 0.035) ** 2)) + Math.exp(-((x / 0.045) ** 2)) - 0.24 * Math.exp(-(((x - 0.08) / 0.04) ** 2)) + 0.28 * Math.exp(-(((x - 0.42) / 0.13) ** 2));

const near = { x: 0, y: 0, at: -1e9 };   // the last place anyone pointed, shared by every CardioBot on the page
let watching = 0;
const note = (e: PointerEvent) => { near.x = e.clientX; near.y = e.clientY; near.at = performance.now(); };

export function Bot({ mood = "idle", size = 56, className, still = false }: { mood?: Mood; size?: number; className?: string; still?: boolean }) {
  const root = useRef<SVGSVGElement>(null), now = useRef(mood), reduced = useReducedMotion() || still;
  now.current = mood;
  const kick = useRef(0);
  useEffect(() => { kick.current = mood === "talk" ? 1 : mood === "no" ? -1 : 0; }, [mood]);

  useEffect(() => {
    const el = root.current; if (!el) return;
    const q = (n: string) => el.querySelector(`[data-b="${n}"]`) as SVGElement;
    const body = q("body"), face = q("face"), eyeL = q("l"), eyeR = q("r"), mouth = q("mouth"), rings = [q("r1"), q("r2"), q("r3")], hush = q("rim");
    if (!watching++) window.addEventListener("pointermove", note, { passive: true });
    const lx = sp(), ly = sp(), sq = sp(1), lean = sp(), hop = sp(), open = sp(1), curve = sp(1), loud = sp(0.6);
    const born = performance.now();
    let raf = 0, last = born, seen = true, blink = last + 1600, wander = { x: 0.2, y: 0, until: 0 }, box = el.getBoundingClientRect(), boxAt = 0;

    const paint = (t: number) => {
      const x = lx.v, y = ly.v;
      // features slide on the sphere, so turning the head turns the rings too
      face.setAttribute("transform", `translate(${(x * 13).toFixed(2)} ${(y * 10).toFixed(2)})`);
      const e = Math.max(0.08, open.v), ew = 1 - Math.abs(x) * 0.18;
      for (const [k, eye] of [[-1, eyeL], [1, eyeR]] as const) eye.setAttribute("transform", `translate(${50 + k * 13.5} 43) scale(${(ew * (1 + k * x * 0.12)).toFixed(3)} ${e.toFixed(3)})`);
      const m = now.current, pace = m === "talk" ? 1.7 : m === "think" ? 0.9 : 0.62, span = m === "talk" ? 1.15 : m === "think" ? 1.6 : 3.1;   // at rest, a clean smile that a beat crosses now and then
      let d = "";
      for (let i = 0; i <= 44; i++) {
        const u = i / 44, px = 50 + (u - 0.5) * 34, fade = Math.sin(u * Math.PI) ** 0.7, k = ((((u * 1.1 - t * pace) % span) + span) % span) - span / 2;
        const py = 60 + curve.v * 4.6 * (1 - (2 * u - 1) ** 2) - beat(k) * 11 * loud.v * fade;
        d += `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      mouth.setAttribute("d", d);
      rings.forEach((r, i) => { const at = (i - 1) * 0.55 - y * 0.5, rad = Math.sqrt(Math.max(0, 1 - at * at)) * 42; r.setAttribute("cy", (50 + at * 42).toFixed(1)); r.setAttribute("rx", rad.toFixed(1)); r.setAttribute("ry", Math.max(0.6, rad * Math.abs(0.2 + y * 0.16)).toFixed(1)); r.setAttribute("transform", `rotate(${(x * 9).toFixed(1)} 50 50)`); });
      const s = sq.v;
      body.setAttribute("transform", `translate(50 ${(92 + hop.v).toFixed(2)}) rotate(${lean.v.toFixed(2)}) scale(${(1 / Math.sqrt(Math.max(0.5, s))).toFixed(3)} ${s.toFixed(3)}) translate(-50 -92)`);
      hush.setAttribute("stroke-dashoffset", (-t * 70).toFixed(1));
    };

    if (reduced) { curve.v = mood === "no" || mood === "care" ? 0 : 1; paint(0.42); return () => { if (!--watching) window.removeEventListener("pointermove", note); }; }

    const frame = (t: number) => {
      raf = 0; const dt = Math.min(0.034, (t - last) / 1000); last = t;
      const m = now.current;
      if (t - boxAt > 400) { box = el.getBoundingClientRect(); boxAt = t; }
      const quiet = t - Math.max(near.at, born - 5000), asleep = m === "idle" && quiet > 45_000;
      // where it looks: at you, unless it is thinking, or nobody has moved for a while
      let tx: number, ty: number;
      if (m === "think") { tx = Math.sin(t / 700) * 0.45; ty = -0.75; }
      else if (m === "listen") { tx = 0; ty = 0.75; }
      else if (m === "care") { tx = 0; ty = 0.1; }
      else if (quiet < 6000) { const dx = near.x - (box.left + box.width / 2), dy = near.y - (box.top + box.height / 2), r = Math.hypot(dx, dy) || 1, f = Math.min(1, r / 260); tx = (dx / r) * f; ty = (dy / r) * f; }
      else { if (t > wander.until) wander = { x: Math.random() * 1.4 - 0.7, y: Math.random() * 0.8 - 0.3, until: t + 1200 + Math.random() * 2600 }; tx = wander.x; ty = wander.y; }
      if (asleep) { tx = 0; ty = 0.35; }
      go(lx, tx, 120, 17, dt); go(ly, ty, 120, 17, dt);
      if (t > blink) blink = t + (Math.random() < 0.2 ? 260 : 2200 + Math.random() * 3600);
      const shut = blink - t > 100 && t > blink - 130 ? 1 : 0;
      go(open, asleep ? 0.08 : shut ? 0.08 : m === "think" ? 0.86 : m === "listen" ? 1.14 : 1, 900, 46, dt);
      go(curve, m === "no" || m === "care" ? 0 : m === "think" ? 0.25 : asleep ? 0.6 : 1, 90, 14, dt);
      go(loud, asleep ? 0.1 : m === "talk" ? 1.05 : m === "care" ? 0.35 : m === "listen" ? 0.3 : m === "think" ? 0.4 : 0.62, 60, 12, dt);
      if (kick.current) { if (kick.current > 0) { sq.vel -= 3; hop.vel -= 90; } else lean.vel += 60; kick.current = 0; }
      const breath = m === "care" ? 0 : Math.sin(t / (asleep ? 1500 : 900)) * (asleep ? 0.03 : 0.014);
      go(sq, 1 + breath + (m === "talk" ? Math.sin(t / 90) * 0.012 : 0), 260, 12, dt); go(hop, 0, 300, 13, dt); go(lean, m === "listen" ? -5 : m === "think" ? 4 : lx.v * 4, 90, 10, dt);
      paint(t / 1000);
      if (seen) raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!raf && seen) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; start(); }); io?.observe(el);
    // poke it: it squashes like a ball
    const poke = () => { sq.vel -= 6; hop.vel -= 40; blink = performance.now() + 100; };
    el.addEventListener("pointerdown", poke);
    start();
    return () => { cancelAnimationFrame(raf); raf = 0; io?.disconnect(); el.removeEventListener("pointerdown", poke); if (!--watching) window.removeEventListener("pointermove", note); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, reduced ? mood : ""]);

  return (
    <svg ref={root} viewBox="0 0 100 100" width={size} height={size} aria-hidden data-mood={mood} className={cn("bot", className)}>
      <g data-b="body">
        <circle cx="50" cy="50" r="42" className="bot-body" />
        {["r1", "r2", "r3"].map((r) => <ellipse key={r} data-b={r} cx="50" cy="50" rx="42" ry="8" className="bot-ring" />)}
        <circle data-b="rim" cx="50" cy="50" r="47" className="bot-rim" />
        <g data-b="face">
          {["l", "r"].map((e) => <g key={e} data-b={e}><ellipse rx="4.3" ry="6.2" className="bot-eye" /></g>)}
          <path data-b="mouth" className="bot-mouth" />
        </g>
      </g>
    </svg>
  );
}
