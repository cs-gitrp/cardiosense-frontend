"use client";
/** One pen drawing per habit. Each draws itself when its hour arrives, and moves once more when you touch it. */
import { useEffect, useRef, useState } from "react";
import type { HabitId } from "@/lib/cardiosense/habits";
import { useReducedMotion } from "@/components/see/hooks";

type Line = { d: string; pen?: boolean; part?: string };

const ART: Record<Exclude<HabitId, "stress">, Line[]> = {
  // a blood pressure dial, its tube and the bulb you squeeze
  numbers: [
    { d: "M330 118 A84 84 0 1 1 162 118 A84 84 0 1 1 330 118 Z" },
    { d: "M190 160 L200 153 M180 118 H193 M190 76 L201 83 M222 47 L228 59 M270 47 L264 59 M302 76 L291 83 M312 118 H299 M302 160 L292 153" },
    { d: "M246 118 L246 62", pen: true, part: "needle" },
    { d: "M246 202 C246 262 190 268 152 244 C136 234 128 236 118 228" },
    { d: "M118 228 C98 246 62 244 50 220 C40 196 62 172 90 178 C112 183 126 206 118 228 Z", part: "bulb" },
  ],
  // a walking shoe, and the road it has covered
  move: [
    { d: "M92 202 C88 158 98 124 112 104 C128 126 152 126 168 108 C200 148 238 160 292 168 C336 174 352 188 352 208 L352 214 H92 Z", part: "shoe" },
    { d: "M86 214 H358 V230 H102 C92 230 86 224 86 214 Z", part: "shoe" },
    { d: "M178 124 L160 142 M198 141 L180 159 M220 153 L204 171 M244 161 L230 178", pen: true, part: "shoe" },
    { d: "M20 252 H380" },
    { d: "M30 190 H66 M16 160 H60 M40 130 H72", part: "wind" },
  ],
  // a bowl with more leaves than anything else
  food: [
    { d: "M70 166 H330 C330 232 278 266 200 266 C122 266 70 232 70 166 Z" },
    { d: "M138 166 C108 122 120 74 162 48 C186 94 182 138 164 166 M162 48 C158 92 152 130 150 166", part: "leaf" },
    { d: "M196 166 C188 116 212 78 262 66 C276 110 258 148 232 166 M262 66 C236 98 220 132 212 166", part: "leaf" },
    { d: "M254 166 A30 30 0 0 1 314 166", pen: true, part: "leaf" },
    { d: "M100 166 C84 146 84 124 98 106 C118 122 124 146 118 166", part: "leaf" },
    { d: "M160 280 H240" },
  ],
  // two cups, and the steam that meets between them
  positive: [
    { d: "M74 140 H168 V208 C168 236 148 250 121 250 C94 250 74 236 74 208 Z M74 160 C42 160 42 212 78 212" },
    { d: "M232 140 H326 V208 C326 236 306 250 279 250 C252 250 232 236 232 208 Z M326 160 C358 160 358 212 322 212" },
    { d: "M121 124 C104 98 146 84 152 58 C158 32 188 34 200 56", pen: true, part: "steam" },
    { d: "M279 124 C296 98 254 84 248 58 C242 32 212 34 200 56", pen: true, part: "steam" },
    { d: "M40 268 H360" },
  ],
  // a cigarette, snapped
  tobacco: [
    { d: "M36 196 L176 152 L184 176 L44 220 Z M82 182 L90 206", part: "left" },
    { d: "M176 152 L186 158 L179 165 L190 170 L184 176", pen: true, part: "left" },
    { d: "M214 168 L356 218 L348 242 L206 192 L215 186 L205 181 L216 176 Z", part: "right" },
    { d: "M60 262 H340" },
  ],
  // the glass, turned over and left there
  alcohol: [
    { d: "M148 40 H252 M200 40 V136" , part: "glass" },
    { d: "M140 254 C124 196 150 136 200 136 C250 136 276 196 260 254 Z", part: "glass" },
    { d: "M60 254 H340" },
    { d: "M168 222 C164 194 174 170 192 160", pen: true, part: "glass" },
  ],
  // the moon over a quiet line
  sleep: [
    { d: "M232 34 A92 92 0 1 0 306 180 A76 76 0 0 1 232 34 Z", part: "crescent" },
    { d: "M312 66 V84 M303 75 H321 M346 128 V142 M339 135 H353 M286 110 V120 M281 115 H291", pen: true, part: "stars" },
    { d: "M20 262 C60 262 70 248 110 248 C150 248 160 262 200 262 C240 262 250 248 290 248 C330 248 340 262 380 262" },
  ],
};

export function HabitDrawing({ id, on }: { id: HabitId; on: boolean }) {
  const [go, setGo] = useState(0);
  if (id === "stress") return <Breath on={on} />;
  return (
    <div className="hb-art" aria-hidden onPointerEnter={() => setGo((n) => n + 1)} onPointerDown={(e) => { if (e.pointerType !== "mouse") setGo((n) => n + 1); }}>
      <svg viewBox="0 0 400 300" data-art={id}>
        {ART[id].map((l, i) => (
          <g key={`${i}-${l.part ? go : 0}`} className={l.part ? `hb-${l.part}` : undefined} data-go={go || undefined}>
            <path d={l.d} pathLength={1} className={l.pen ? "pen" : undefined} style={{ ["--i" as string]: i }} />
          </g>
        ))}
      </svg>
    </div>
  );
}

const N = 260;
/** A tangled line that loosens into slow waves, about as fast as a long breath out. Press to tangle it again. */
function Breath({ on }: { on: boolean }) {
  const path = useRef<SVGPathElement>(null), knot = useRef(1), held = useRef(false), reduced = useReducedMotion();
  useEffect(() => {
    const el = path.current;
    if (!el) return;
    const draw = (k: number, t: number) => {
      let d = "";
      for (let i = 0; i <= N; i++) {
        const u = i / N, env = Math.sin(Math.PI * u) ** 0.8;
        const x = 10 + 380 * u + k * env * (92 * Math.sin(u * 31 + t * 0.4) + 44 * Math.sin(u * 57 + 1.3));
        const y = 150 + (1 - k) * 26 * Math.sin(u * Math.PI * 4 - t) + k * env * (84 * Math.cos(u * 27 + 0.6) + 40 * Math.sin(u * 49 - t * 0.3));
        d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      el.setAttribute("d", d);
    };
    if (reduced || !on) { draw(reduced ? 0 : 1, 0); return; }
    let raf = 0, last = performance.now(), t = 0, seen = true;
    const step = (now: number) => {
      raf = 0;
      const dt = Math.min(50, now - last) / 1000;
      last = now;
      t += dt * 0.9;
      knot.current += ((held.current ? 1 : 0) - knot.current) * Math.min(1, dt * (held.current ? 5 : 0.85));
      draw(knot.current, t);
      if (seen) raf = requestAnimationFrame(step);
    };
    const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) start(); });
    if (io) io.observe(el); else draw(0, 0);
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [on, reduced]);
  const hold = (v: boolean) => { held.current = v; };
  return (
    <div className="hb-art">
      <button type="button" className="hb-breath" aria-label="A tangled line that loosens. Hold to tangle it, let go to let it settle."
        onPointerDown={() => hold(true)} onPointerUp={() => hold(false)} onPointerLeave={() => hold(false)} onPointerCancel={() => hold(false)}
        onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); hold(true); } }} onKeyUp={() => hold(false)} onBlur={() => hold(false)}>
        <svg viewBox="0 0 400 300" aria-hidden><path ref={path} className="pen loose" /></svg>
        {!reduced && <span>Hold it, then let go</span>}
      </button>
    </div>
  );
}
