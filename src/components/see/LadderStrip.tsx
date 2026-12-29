"use client";
/** A person's own recording with the ladder under it: every signal from the upper chambers, how long it took to get
 *  through, and the ones no beat followed. Only when the reading itself says second-degree block is likely. */
import { useEffect, useMemo, useRef } from "react";
import type { AtriaFound, SeeData } from "@/lib/see";
import { cssVar } from "./hooks";
import { crossingWords, drawLadder, signalsOf } from "./ladder";

export function LadderStrip({ see, atria }: { see: Extract<SeeData, { ok: true }>; atria: AtriaFound }) {
  const ref = useRef<HTMLCanvasElement>(null), s = useMemo(() => signalsOf(see, atria), [see, atria]), secs = see.rhythm.seconds;
  useEffect(() => {
    const cv = ref.current, c = cv?.getContext("2d");
    if (!cv || !c) return;
    const draw = () => {
      const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
      if (!w) return;
      cv.width = Math.round(w * d); cv.height = Math.round(h * d);
      const y = see.set.leads[see.stripLead]!, fs = see.set.fs, pps = w / secs, mv = (pps / 25) * 10, y0 = h * 0.34;
      c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
      c.strokeStyle = cssVar(cv, "--ink", "#241c1a"); c.lineWidth = 1.6; c.lineJoin = "round"; c.beginPath();
      y.forEach((v, i) => (i ? c.lineTo((i / fs) * pps, y0 - v * mv) : c.moveTo(0, y0 - v * mv))); c.stroke();
      drawLadder(c, s, { top: h * 0.54, bottom: h * 0.96, left: 0, right: w, X: (t) => t * pps, T: secs, times: true, look: { ink: cssVar(cv, "--ink", "#241c1a"), accent: cssVar(cv, "--pen", "#cf4430"), font: `500 15px ${cssVar(cv, "--font-hm", "monospace")}` } });
    };
    draw();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(draw); ro?.observe(cv);
    const mo = new MutationObserver(draw); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    void document.fonts?.ready.then(draw);
    return () => { ro?.disconnect(); mo.disconnect(); };
  }, [see, s, secs]);
  const lost = s.lost, n = s.list.length;
  return (
    <>
      <p className="see-note">{n} signals set out from the upper chambers. {n - lost} made a beat; {lost === 1 ? "one" : lost} didn&rsquo;t.</p>
      <div className="see-ladder" role="region" aria-label="Every signal, along the recording" tabIndex={0}><canvas ref={ref} aria-hidden /></div>
      <ol className="sr-only">{s.list.map((x, i) => <li key={i}>{crossingWords(x, i)}</li>)}</ol>
      <p className="mt-3 text-sm text-ink-3">Top row: the upper chambers. Slanted line: the way through, in milliseconds. Bottom row: the lower chambers. Lead {see.stripLead}, {secs.toFixed(0)} seconds.</p>
    </>
  );
}
