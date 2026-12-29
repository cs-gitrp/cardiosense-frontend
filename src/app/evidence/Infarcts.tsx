"use client";
/** The 269 test ECGs whose cardiologist was sure of an infarct, one small strip each. A strip the reader says something
 *  about beats; one it stays silent on is a flat line. The switch takes "I can't settle this" away and gives it back
 *  (ml/results/evidence/safety.json, copied by scripts/make-hood-data.mjs). */
import { useEffect, useRef, useState } from "react";
import proof from "@/lib/cardiosense/hood/data/proof.json";
import { int, pc } from "@/lib/cardiosense/hood/format";
import { Segmented } from "@/components/ui/Segmented";
import { cssVar, useReducedMotion } from "@/components/see/hooks";

const D = proof.infarcts, RAISED = D.named + D.unsettled;
// one beat across a strip: x from 0 to 1, height from -1 to 1
const BEAT: [number, number][] = [[0, 0], [0.2, 0], [0.26, 0.16], [0.32, 0], [0.4, 0], [0.44, -0.14], [0.5, 1], [0.56, -0.3], [0.6, 0], [0.7, 0.04], [0.78, 0.3], [0.86, 0], [1, 0]];
/** Rises past its height and settles, like a needle. */
export const kick = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t));
/** Columns that fit n strips into a w by h sheet, each strip about 1.5 times as wide as it is tall. */
export function columns(n: number, w: number, h: number): number {
  let best = 1, size = 0;
  for (let c = 1; c <= n; c++) { const s = Math.min(w / c, (h / Math.ceil(n / c)) * 1.5); if (s > size) { size = s; best = c; } }
  return best;
}

/** A number on its way to the next one. */
function useCount(to: number, still: boolean): number {
  const [n, setN] = useState(to), now = useRef(to);
  useEffect(() => {
    if (still || typeof requestAnimationFrame === "undefined") { now.current = to; setN(to); return; }
    const from = now.current, t0 = performance.now(); let raf = 0;
    const step = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / 1000)), v = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); now.current = v; setN(v); if (k < 1) raf = requestAnimationFrame(step); };
    if (from !== to) raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, still]);
  return n;
}

export function Infarcts() {
  const ref = useRef<HTMLCanvasElement>(null), still = useReducedMotion();
  const [says, setSays] = useState(true), want = useRef(true), poke = useRef<() => void>(() => {});
  const touched = useRef(false), count = useCount(says ? RAISED : D.named, still);
  want.current = says;
  useEffect(() => { poke.current(); }, [says]);

  useEffect(() => {
    const cv = ref.current, c = cv?.getContext("2d");
    if (!cv || !c) return;
    let raf = 0, shown = still, at = { x: -999, y: -999 }, cols = 20, w = 0, h = 0, timer = 0;
    const named = new Float32Array(D.n), amp = new Float32Array(D.n), start = new Float32Array(D.n), goal = new Float32Array(D.n), base = new Float32Array(D.n);
    const lay = () => {
      w = cv.clientWidth; h = cv.clientHeight; if (!w) return;
      const d = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(w * d); cv.height = Math.round(h * d); c.setTransform(d, 0, 0, d, 0, 0); cols = columns(D.n, w, h);
    };
    const aim = (now: number, slow: number) => {
      let k = 0;
      for (let i = 0; i < D.n; i++) {
        named[i] = i < D.named ? 1 : 0;
        const g = shown && (i < D.named || (i < RAISED && want.current)) ? 1 : 0;
        if (g !== goal[i]) { base[i] = amp[i]; goal[i] = g; start[i] = now + k * slow; k++; }
      }
    };
    const draw = (now: number) => {
      const cw = w / cols, ch = h / Math.ceil(D.n / cols), red = cssVar(cv, "--pen", "#cf4430"), amber = cssVar(cv, "--unsure-mark", "#c27d1f"), quiet = cssVar(cv, "--ink-3", "#6c5e57");
      let busy = false;
      c.clearRect(0, 0, w, h); c.lineJoin = "round"; c.lineCap = "round";
      for (let i = 0; i < D.n; i++) {
        const t = still ? 1 : (now - start[i]) / 900;
        if (t < 1) busy = true;
        amp[i] = base[i] + (goal[i] - base[i]) * (goal[i] ? kick(t) : Math.min(1, Math.max(0, t * 2)));
        const x = (i % cols) * cw, y = Math.floor(i / cols) * ch, near = Math.max(0, 1 - Math.hypot(at.x - x - cw / 2, at.y - y - ch / 2) / 90);
        const a = amp[i] * (1 + near * 0.35), top = y + ch * 0.68, tall = ch * 0.5;
        c.strokeStyle = amp[i] < 0.02 ? quiet : named[i] ? red : amber; c.lineWidth = amp[i] < 0.02 ? 1.2 : Math.max(1.5, Math.min(2.6, cw / 22)) + near * 0.6;
        c.beginPath(); BEAT.forEach(([bx, by], k) => { const px = x + cw * (0.1 + bx * 0.8), py = top - by * a * tall; if (k) c.lineTo(px, py); else c.moveTo(px, py); }); c.stroke();
      }
      return busy;
    };
    const run = (now: number) => { raf = draw(now) ? requestAnimationFrame(run) : 0; };
    const go = () => { if (!raf) raf = requestAnimationFrame(run); };
    poke.current = () => { aim(performance.now(), 11); if (still) draw(0); else go(); };
    const appear = () => {
      if (still) { aim(0, 0); draw(0); return; }
      // the first look tells the story by itself: only the certain ones, then the rest speak up
      shown = true; if (!touched.current) { want.current = false; setSays(false); }
      aim(performance.now(), 5); go();
      timer = window.setTimeout(() => { if (!touched.current) setSays(true); }, 2300);
    };
    lay(); draw(0);
    const io = still || typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { if (e.isIntersecting) { io!.disconnect(); appear(); } }, { threshold: 0.4 });
    if (io) io.observe(cv); else appear();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { lay(); draw(performance.now()); }); ro?.observe(cv);
    const mo = new MutationObserver(() => draw(performance.now())); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const move = (e: PointerEvent) => { if (e.pointerType === "touch" || still) return; const b = cv.getBoundingClientRect(); at = { x: e.clientX - b.left, y: e.clientY - b.top }; go(); }, out = () => { at = { x: -999, y: -999 }; go(); };
    cv.addEventListener("pointermove", move); cv.addEventListener("pointerleave", out);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); io?.disconnect(); ro?.disconnect(); mo.disconnect(); cv.removeEventListener("pointermove", move); cv.removeEventListener("pointerleave", out); };
  }, [still]);

  return (
    <section className="ev-sec inf" aria-labelledby="inf-h" id="infarcts">
      <div className="ev-head">
        <h2 id="inf-h" className="display-m">It speaks up even when it can&rsquo;t be sure</h2>
        <p className="lede">
          {D.n} test ECGs came from hearts whose cardiologist was sure of an infarct: a heart attack, recent or years old. A reader that spoke only when certain would raise {D.named} of them.
          CardioSense also says &ldquo;I can&rsquo;t settle this, show a doctor&rdquo;, and that raises {D.unsettled} more.
        </p>
      </div>
      <div className="inf-in">
        <div className="inf-say">
          <p className="inf-n"><b aria-hidden>{count}</b><span className="sr-only">{says ? RAISED : D.named}</span> <span>of {D.n} raised</span></p>
          <Segmented<"both" | "sure"> label="When the reader speaks" value={says ? "both" : "sure"} size="sm"
            onChange={(v) => { touched.current = true; setSays(v === "both"); }}
            options={[{ value: "sure", label: "Only when certain" }, { value: "both", label: "The CardioSense way" }]} />
          <ul className="inf-key">
            <li data-k="named"><b>{D.named}</b> named: a likely infarct, injury or lack of blood</li>
            <li data-k="unsettled" data-off={!says || undefined}><b>{D.unsettled}</b> {says ? "“can’t settle this”, sent to a doctor" : "silent, without “can’t settle this”"}</li>
            <li data-k="quiet"><b>{D.quiet}</b> silent. It is why every reading says: chest pain now, call 112</li>
          </ul>
        </div>
        <canvas ref={ref} role="img" aria-label={`${D.n} strips, one for each ECG. ${says ? `${D.named} beat in red, ${D.unsettled} in amber, ${D.quiet} are flat.` : `${D.named} beat in red, ${D.n - D.named} are flat.`}`} />
      </div>
      <p className="ev-aside">
        And it doesn&rsquo;t cry wolf: of {int(D.others)} ECGs with no infarct, injury or lack of blood on record, {D.nudged} got a &ldquo;can&rsquo;t settle this&rdquo; ({pc(D.nudged / D.others)}) and {D.miscalled} a likely call ({pc(D.miscalled / D.others)}). The ECGs are from PTB-XL&rsquo;s test part,
        which no model learned from; most of its infarcts are old ones. The rule&rsquo;s one setting was chosen on {int(D.set_on)} other ECGs, and this is its third version, each held to the same two bars written down beforehand.
      </p>
    </section>
  );
}
