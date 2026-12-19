"use client";
/** One reading's own beats on the strip. Switched on, the pen runs along them at the speed they were recorded. */
import { useEffect, useId, useRef } from "react";
import { useReducedMotion } from "@/components/see/hooks";
import type { Trace } from "./beats";

export function Beat({ trace, on }: { trace: Trace; on: boolean }) {
  const reduced = useReducedMotion(), id = useId(), clip = useRef<SVGRectElement>(null), dot = useRef<SVGCircleElement>(null), svg = useRef<SVGSVGElement>(null);
  const w = trace.widthMm;
  useEffect(() => {
    const el = svg.current;
    if (!on || reduced || !el || typeof dot.current?.animate !== "function") return;
    const ms = (w / 25) * 1000, step = Math.max(1, Math.floor(trace.points.length / 160));
    const pts = trace.points.filter((_, i) => i % step === 0 || i === trace.points.length - 1);
    const opts = { duration: ms, easing: "linear" };
    const runs = [
      dot.current.animate(pts.map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)`, offset: x / w })), opts),
      clip.current!.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], opts),
    ];
    el.dataset.run = "";
    runs[0].onfinish = () => { delete el.dataset.run; };
    return () => { runs.forEach((r) => r.cancel()); delete el.dataset.run; };
  }, [on, reduced, trace, w]);
  return (
    <svg ref={svg} className="kp-beat" viewBox={`0 0 ${w} 10`} aria-hidden>
      <clipPath id={id}><rect ref={clip} x={0} y={-60} width={w} height={120} /></clipPath>
      {/* past the recording the line only says time went by, so it is drawn lighter; here it comes back to rest */}
      <path className="kp-flat" d={`M${w} ${trace.endMm}c3 0 3 ${-trace.endMm} 6 ${-trace.endMm}`} />
      <path className="kp-faint" d={trace.d} />
      <g clipPath={`url(#${id})`}><path className="kp-line" d={trace.d} /></g>
      <circle ref={dot} className="kp-dot" r={0.8} />
    </svg>
  );
}
