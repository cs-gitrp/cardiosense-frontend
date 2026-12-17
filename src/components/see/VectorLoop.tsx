"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { sampleAt, type BeatTimings, type LoopSummary, type MedianBeat, type Vcg } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { cn } from "@/lib/utils";
import type { BeatClock } from "./clock";
import { cssVar } from "./hooks";

export type LoopView = "frontal" | "horizontal" | "sagittal";
/** Camera turns, degrees: yaw about the body's long axis, pitch about the screen's horizontal. */
export const VIEWS: Record<LoopView, { yaw: number; pitch: number }> = {
  frontal: { yaw: 0, pitch: 0 },
  horizontal: { yaw: 0, pitch: 90 },
  sagittal: { yaw: 90, pitch: 0 },
};

/**
 * Project a Frank-axis point (X left, Y feet, Z back) to the screen. At yaw 0 and pitch 0 the viewer stands in front
 * of the patient: the patient's left is on the screen's right and the feet are down. Returns [screen x, screen y, depth].
 */
export function project(p: [number, number, number], yawDeg: number, pitchDeg: number): [number, number, number] {
  const a = (yawDeg * Math.PI) / 180;
  const b = (pitchDeg * Math.PI) / 180;
  const x1 = p[0] * Math.cos(a) + p[2] * Math.sin(a);
  const z1 = -p[0] * Math.sin(a) + p[2] * Math.cos(a);
  const y2 = p[1] * Math.cos(b) - z1 * Math.sin(b);
  const z2 = p[1] * Math.sin(b) + z1 * Math.cos(b);
  return [x1, y2, z2];
}

/** The views that match a camera angle, if any (for the view buttons). */
function viewOf(yaw: number, pitch: number): LoopView | null {
  for (const [k, v] of Object.entries(VIEWS) as [LoopView, { yaw: number; pitch: number }][]) {
    if (Math.abs(((yaw - v.yaw + 540) % 360) - 180) < 1 && Math.abs(pitch - v.pitch) < 1) return k;
  }
  return null;
}

export function VectorLoop({ vcg, mb, timings, loop, clock, axisDeg, showAxisLabel, desc }: {
  vcg: Vcg;
  mb: MedianBeat;
  timings: BeatTimings;
  loop: LoopSummary;
  clock: BeatClock;
  /** The frontal QRS axis to draw as an arrow (the 12-lead one). */
  axisDeg: number | null;
  showAxisLabel: boolean;
  desc: string;
}) {
  const t = useT();
  const theme = usePrefsOptional()?.resolvedTheme;
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const wrap = useRef<HTMLDivElement | null>(null);
  const [cam, setCam] = useState(VIEWS.frontal);
  const [size, setSize] = useState(320);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const frontalOnly = vcg.mode === "frontal";

  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setSize(Math.max(200, Math.min(520, Math.floor(e.contentRect.width)))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback((ms: number) => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== size * dpr) { c.width = size * dpr; c.height = size * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const col = {
      line: cssVar(c, "--line-strong", "#c9d0d9"),
      ink: cssVar(c, "--ink", "#0e141b"),
      ink3: cssVar(c, "--ink-3", "#636d7b"),
      heart: cssVar(c, "--heart", "#c1123f"),
      trace: cssVar(c, "--trace", "#111820"),
      surface: cssVar(c, "--surface", "#ffffff"),
    };
    const half = size / 2;
    const scale = (0.36 * size) / Math.max(0.05, loop.qrsPeakMv);
    const pr = (p: [number, number, number]) => {
      const [x, y] = project(p, cam.yaw, cam.pitch);
      return [half + x * scale, half + y * scale] as const;
    };
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // body axes, labelled at both ends
    const R = (0.4 * size) / scale;
    const axes: [[number, number, number], string][] = [
      [[R, 0, 0], t("see.loop.left")], [[-R, 0, 0], t("see.loop.right")],
      [[0, R, 0], t("see.loop.feet")], [[0, -R, 0], t("see.loop.head")],
      ...(frontalOnly ? [] : ([[[0, 0, R], t("see.loop.back")], [[0, 0, -R], t("see.loop.front")]] as [[number, number, number], string][])),
    ];
    ctx.lineWidth = 1;
    ctx.strokeStyle = col.line;
    ctx.fillStyle = col.ink3;
    for (const [p, name] of axes) {
      const [x, y] = pr(p);
      if (Math.hypot(x - half, y - half) < 14) continue; // pointing at the viewer
      ctx.beginPath(); ctx.moveTo(half, half); ctx.lineTo(x, y); ctx.stroke();
      const k = 1 + 12 / Math.max(1, Math.hypot(x - half, y - half));
      const w = ctx.measureText(name).width / 2 + 3;
      ctx.fillText(name, Math.min(size - w, Math.max(w, half + (x - half) * k)), Math.min(size - 8, Math.max(8, half + (y - half) * k)));
    }
    // loops
    const seg = (from: number, to: number, color: string, width: number) => {
      const a = sampleAt(mb, from);
      const b = sampleAt(mb, to);
      ctx.beginPath();
      for (let i = a; i <= b; i++) {
        const [x, y] = pr([vcg.x[i], vcg.y[i], vcg.z[i]]);
        if (i === a) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.stroke();
    };
    if (timings.pOn !== null && timings.pOff !== null) seg(timings.pOn, timings.pOff, col.ink3, 1.5);
    seg(timings.tOn, timings.tOff, col.trace, 1.6);
    seg(timings.qrsOn, timings.qrsOff, col.heart, 2.2);
    // the 12-lead frontal axis
    if (axisDeg !== null) {
      const a = (axisDeg * Math.PI) / 180;
      const L = 0.9 * loop.qrsPeakMv;
      const [x, y] = pr([L * Math.cos(a), L * Math.sin(a), 0]);
      if (Math.hypot(x - half, y - half) > 8) {
        ctx.strokeStyle = col.ink; ctx.fillStyle = col.ink; ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(half, half); ctx.lineTo(x, y); ctx.stroke();
        ctx.setLineDash([]);
        const ang = Math.atan2(y - half, x - half);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 9 * Math.cos(ang - 0.4), y - 9 * Math.sin(ang - 0.4));
        ctx.lineTo(x - 9 * Math.cos(ang + 0.4), y - 9 * Math.sin(ang + 0.4));
        ctx.closePath(); ctx.fill();
        if (showAxisLabel) {
          ctx.font = "600 11px system-ui, sans-serif";
          const lx = x + 18 * Math.cos(ang);
          // nearly level arrows: lift the label off the body axis and its name
          const ly = y + 18 * Math.sin(ang) - (Math.abs(Math.sin(ang)) < 0.5 ? 14 : 0);
          ctx.textAlign = Math.cos(ang) > 0.3 ? "left" : Math.cos(ang) < -0.3 ? "right" : "center";
          ctx.fillText(t("see.loop.axisArrow", { deg: Math.round(axisDeg) }), Math.min(size - 4, Math.max(4, lx)), Math.min(size - 8, Math.max(8, ly)));
        }
      }
    }
    // now: the current vector and its tip
    const i = sampleAt(mb, ms);
    const [nx, ny] = pr([vcg.x[i], vcg.y[i], vcg.z[i]]);
    ctx.strokeStyle = col.ink3; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(half, half); ctx.lineTo(nx, ny); ctx.stroke();
    ctx.fillStyle = col.ink; ctx.strokeStyle = col.surface; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(nx, ny, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }, [cam, size, vcg, mb, timings, loop, axisDeg, showAxisLabel, frontalOnly, t]);

  useEffect(() => {
    draw(clock.get());
    return clock.subscribe(draw);
    // theme: the colours come from CSS, so a theme change must redraw
  }, [draw, clock, theme]);

  const turn = (dYaw: number, dPitch: number) =>
    setCam((c) => ({ yaw: (c.yaw + dYaw + 360) % 360, pitch: Math.max(-90, Math.min(90, c.pitch + dPitch)) }));

  const onKey = (e: React.KeyboardEvent) => {
    if (frontalOnly) return;
    const k = e.key;
    const d = e.shiftKey ? 30 : 10;
    if (k === "ArrowLeft") turn(-d, 0);
    else if (k === "ArrowRight") turn(d, 0);
    else if (k === "ArrowUp") turn(0, d);
    else if (k === "ArrowDown") turn(0, -d);
    else return;
    e.preventDefault();
  };

  const view = viewOf(cam.yaw, cam.pitch);
  return (
    <div className="space-y-3">
      {!frontalOnly && (
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label={t("see.loop.view")} className="inline-flex rounded-[11px] border border-line bg-surface-2 p-[3px]">
            {(["frontal", "horizontal", "sagittal"] as LoopView[]).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setCam(VIEWS[v])}
                className={cn("h-7 rounded-[8px] px-2.5 text-xs font-medium transition-colors",
                  view === v ? "bg-surface text-ink shadow-1" : "text-ink-3 hover:text-ink")}>
                {t(`see.loop.${v}`)}
              </button>
            ))}
          </div>
          <span className="text-xs text-ink-3">{t("see.loop.rotateHint")}</span>
        </div>
      )}
      <div ref={wrap} className="mx-auto w-full max-w-[520px]">
        <canvas
          ref={canvas}
          tabIndex={frontalOnly ? undefined : 0}
          role="img"
          aria-label={t("see.loop.canvas", { desc })}
          aria-roledescription={frontalOnly ? undefined : "rotatable"}
          onKeyDown={onKey}
          onPointerDown={(e) => {
            if (frontalOnly) return;
            drag.current = { x: e.clientX, y: e.clientY, ...cam };
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            setCam({ yaw: (d.yaw + (e.clientX - d.x) * 0.6 + 360) % 360, pitch: Math.max(-90, Math.min(90, d.pitch - (e.clientY - d.y) * 0.6)) });
          }}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
          className="block touch-none rounded-[10px] border border-line bg-surface outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--heart)]"
          style={{ width: size, height: size, cursor: frontalOnly ? "default" : "grab" }}
        />
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-hidden>
        {timings.pOn !== null && <li className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4 bg-[color:var(--ink-3)]" />P</li>}
        <li className="flex items-center gap-1.5"><span className="inline-block h-1 w-4 bg-[color:var(--heart)]" />QRS</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4 bg-[color:var(--trace)]" />T</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[color:var(--ink)]" />{t("see.loop.now")}</li>
      </ul>
    </div>
  );
}
