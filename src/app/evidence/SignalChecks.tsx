"use client";
/** "Every beat, and the signal before it" on the evidence page: how the P-wave and beat finder behind the ladder did
 *  beside two cardiologists' marks (scripts/check-atria.mjs writes the numbers). One dot for every P wave it found, at
 *  its distance from their mark, on ECG paper. */
import { useEffect, useRef } from "react";
import check from "@/lib/see/atria-check.json";
import { int, pc } from "@/lib/cardiosense/hood/format";
import { cssVar, useReducedMotion } from "@/components/see/hooks";

const { isp, ispTest } = check, BIN = 5, FROM = -80, all = isp.spread.reduce((s, v) => s + v, 0), out = isp.found - all, tallest = Math.max(...isp.spread);
const ease = (t: number) => 1 - (1 - t) ** 4;

export function SignalChecks() {
  const ref = useRef<HTMLCanvasElement>(null), reduced = useReducedMotion();
  useEffect(() => {
    const cv = ref.current, c = cv?.getContext("2d");
    if (!cv || !c) return;
    let raf = 0, t = reduced ? 1 : 0, dots: { x: number; y: number; from: number; wait: number }[] = [], pitch = 3;
    const lay = () => {
      const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
      if (!w) return;
      cv.width = Math.round(w * d); cv.height = Math.round(h * d); c.setTransform(d, 0, 0, d, 0, 0);
      const bin = w / isp.spread.length;
      pitch = Math.sqrt((bin * (h - 26)) / tallest);
      const across = Math.max(1, Math.floor(bin / pitch)), gap = bin / across, up = (h - 26) / Math.ceil(tallest / across);
      pitch = Math.min(gap, up); dots = [];
      let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      isp.spread.forEach((n, b) => { for (let i = 0; i < n; i++) dots.push({ x: b * bin + ((i % across) + 0.5) * gap, y: h - (Math.floor(i / across) + 0.5) * up, from: rnd() * w, wait: rnd() * 0.45 }); });
    };
    const draw = () => {
      const w = cv.clientWidth, h = cv.clientHeight, s = Math.max(1, pitch * 0.72);
      c.clearRect(0, 0, w, h);
      // the paper: one small square is 40 ms
      c.strokeStyle = cssVar(cv, "--line", "#ddc9c0"); c.lineWidth = 1; c.beginPath();
      for (let i = 0; i <= 4; i++) { const x = Math.min(w - 0.5, Math.round((i / 4) * w) + 0.5); c.moveTo(x, 0); c.lineTo(x, h); }
      c.stroke();
      c.fillStyle = cssVar(cv, "--ink", "#241c1a");
      for (const p of dots) { const k = ease(Math.max(0, Math.min(1, (t * 1.45 - p.wait) / 1))); if (k > 0) c.fillRect(p.from + (p.x - p.from) * k - s / 2, p.y * k - s / 2, s, s); }
      c.strokeStyle = cssVar(cv, "--pen", "#cf4430"); c.lineWidth = 2.4; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
    };
    lay(); draw();
    let start = 0;
    const run = (now: number) => { start ||= now; t = Math.min(1, (now - start) / 1700); draw(); if (t < 1) raf = requestAnimationFrame(run); };
    const io = reduced || typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { if (e.isIntersecting) { io!.disconnect(); raf = requestAnimationFrame(run); } }, { threshold: 0.35 });
    if (io) io.observe(cv); else { t = 1; draw(); }
    const again = () => { lay(); draw(); }, ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(again); ro?.observe(cv);
    const mo = new MutationObserver(draw); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { cancelAnimationFrame(raf); io?.disconnect(); ro?.disconnect(); mo.disconnect(); };
  }, [reduced]);
  const within = isp.spread.reduce((s, v, i) => s + (Math.abs(FROM + BIN * (i + 0.5)) < 40 ? v : 0), 0);
  return (
    <section className="ev-sec" aria-labelledby="sg-h" id="every-signal">
      <div className="ev-head">
        <h2 id="sg-h" className="display-m">Every beat, and the signal before it</h2>
        <p className="lede">
          Two cardiologists marked where each P wave starts on {int(isp.records + isp.withoutP.records)} public ECGs. CardioSense marked them too, one by one. Each dot is a P wave it found, set down
          where it landed beside their line.
        </p>
      </div>
      <figure className="sg">
        <canvas ref={ref} role="img" aria-label={`${int(all)} P waves by distance from the cardiologists' mark. Half lie within ${isp.onsetMs.median} milliseconds of it, 9 in 10 within ${isp.onsetMs.p90}.`} />
        <div className="sg-ax" aria-hidden>{["80 ms earlier", "40", "their mark", "40", "80 ms later"].map((x, i) => { const T = i === 2 ? "b" : "span"; return <T key={i} style={{ ["--x" as string]: `${i * 25}%` }}>{x}</T>; })}</div>
        <figcaption>One square is 40 ms, the smallest square on ECG paper. {pc(within / isp.found)} land within one square of the mark, half within {isp.onsetMs.median} ms.{out > 0 && <> {out} fell off this sheet.</>}</figcaption>
      </figure>
      <dl className="sg-n">
        <div><dd>{int(isp.beats.found)}<small> of {int(isp.beats.marked)}</small></dd><dt>beats found, with {isp.beats.wrong} it saw that weren&rsquo;t there</dt></div>
        <div><dd>{pc(isp.sensitivity)}</dd><dt>of the P waves found, in the {isp.read} ECGs it read</dt></div>
        <div><dd>{pc(isp.precision)}</dd><dt>of those it found were right</dt></div>
        <div><dd>{isp.withoutP.refused}<small> of {isp.withoutP.records}</small></dd><dt>ECGs with no P wave to find, left alone</dt></div>
      </dl>
      <p className="ev-aside sg-how">
        Most of these ECGs helped set its rules. {ispTest.records + ispTest.withoutP.records} were kept back and read once, at the end: {pc(ispTest.sensitivity)} found, {pc(ispTest.precision)} right. It works on six leads or more.{" "}
        <a className="pen-link" href="https://zenodo.org/records/14679837" target="_blank" rel="noopener noreferrer">ISP delineation dataset</a>{" "}
        <a className="pen-link" href="/learn/2avb#missing">See what it is for</a>
      </p>
    </section>
  );
}
