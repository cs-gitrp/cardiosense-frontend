"use client";
/** Two sheets of ECG paper held to the light. Each carries its day's typical beat, set at its main spike, at one true
 *  scale; pull them apart to see each alone, push them together and the two grids, and the two hearts, line up. */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "@/components/see/hooks";
import type { Analysis } from "@/lib/cardiosense/types";
import { buildSee, type Lead, type MedianBeat } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";

const ORDER: Lead[] = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
type P = [number, number];
const line = (p: P[]) => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

export function Sheets({ earlier, later, names }: { earlier: Analysis; later: Analysis; names: [string, string] }) {
  const t = useT();
  const a = useMemo(() => buildSee(earlier), [earlier]), b = useMemo(() => buildSee(later), [later]);
  const shared = a.ok && b.ok ? ORDER.filter((l) => a.mb.leads[l] && b.mb.leads[l]) : [];
  const [pick, setPick] = useState<Lead | null>(null);
  const lead = pick && shared.includes(pick) ? pick : shared.includes("II") ? "II" : shared[0];
  // a reading that was refused has no beat worth laying over another
  const refused = [earlier, later].some((x) => x.diagnosis.status === "refused");
  if (!a.ok || !b.ok || !lead || refused) return <p className="cm-nobeat lede">{t("keep.compare.noBeat")}</p>;
  return (
    <section className="cm-sheets" aria-label={t("keep.compare.slide")}>
      <Stage a={a.mb} b={b.mb} lead={lead} names={names} />
      <div className="cm-under">
        {shared.length > 1 && <Leads all={shared} value={lead} onChange={setPick} />}
        <p>{t("keep.compare.sheets")}</p>
      </div>
    </section>
  );
}

function Leads({ all, value, onChange }: { all: Lead[]; value: Lead; onChange: (l: Lead) => void }) {
  const t = useT(), refs = useRef<(HTMLButtonElement | null)[]>([]), at = all.indexOf(value);
  return (
    <div className="cm-leads" role="radiogroup" aria-label={t("keep.compare.lead")} onKeyDown={(e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const n = (at + d + all.length) % all.length;
      onChange(all[n]);
      refs.current[n]?.focus();
    }}>
      <span aria-hidden>{t("keep.compare.lead")}</span>
      {all.map((l, i) => (
        <button key={l} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={l === value} tabIndex={l === value ? 0 : -1} onClick={() => onChange(l)}>{l}</button>
      ))}
    </div>
  );
}

function Stage({ a, b, lead, names }: { a: MedianBeat; b: MedianBeat; lead: Lead; names: [string, string] }) {
  const t = useT(), id = useId(), reduced = useReducedMotion(), box = useRef<HTMLDivElement>(null), held = useRef(false);
  const [W, setW] = useState(1200), [p, setP] = useState(100);
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  // they arrive side by side and come together once they are on screen: that shows what the handle does
  useEffect(() => {
    if (held.current) return;
    if (reduced || typeof IntersectionObserver === "undefined") { setP(0); return; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now() + 700;
      const go = (now: number) => {
        if (held.current) return;
        const k = Math.min(1, Math.max(0, (now - t0) / 1500));
        setP(100 * (1 - k) ** 4);
        if (k < 1) raf = requestAnimationFrame(go);
      };
      raf = requestAnimationFrame(go);
    }, { threshold: 0.4 });
    if (box.current) io.observe(box.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [reduced]);

  const small = W < 620;
  const g = useMemo(() => {
    const ya = a.leads[lead]!, yb = b.leads[lead]!, pre = Math.max(a.preMs, b.preMs) / 1000, post = Math.max(a.postMs, b.postMs) / 1000;
    let up = 0.5, dn = 0.3;
    for (const y of [ya, yb]) for (let i = 0; i < y.length; i++) { up = Math.max(up, y[i]); dn = Math.max(dn, -y[i]); }
    const H = small ? 440 : 600, head = small ? 70 : 84, foot = small ? 96 : 104, edge = small ? 14 : 40, padMm = small ? 1.5 : 3;
    const spanMm = (pre + post) * 25 + 2 * padMm, share = small ? 0.66 : 0.44;
    const mm = Math.min((W * share) / spanMm, (H - head - foot) / ((up + dn) * 10)), w = Math.max(spanMm * mm, W * (small ? 0.62 : 0.42)), left = (pre * 25 + padMm) * mm + (w - spanMm * mm) / 2;
    const y0 = head + (H - head - foot - (up + dn) * 10 * mm) / 2 + up * 10 * mm;
    const pts = (y: Float64Array, m: MedianBeat): P[] => {
      const s = Math.max(1, Math.round(m.fs / 250)), out: P[] = [];
      for (let i = 0; i < y.length; i += s) out.push([((i - m.pre) / m.fs) * 25 * mm, y0 - y[i] * 10 * mm]);
      return out;
    };
    const pa = pts(ya, a), pb = pts(yb, b), lo = Math.max(pa[0][0], pb[0][0]), hi = Math.min(pa[pa.length - 1][0], pb[pb.length - 1][0]);
    const inside = (q: P[]) => q.filter(([x]) => x >= lo - 0.1 && x <= hi + 0.1);
    return {
      H, mm, w, left, y0, top: small ? 18 : 24, floor: H - foot + (small ? 18 : 22), cx: W / 2 - (w / 2 - left),
      // together, both sit in the middle; apart, each goes as far as its own edge of the table
      reach: Math.min((W - 2 * edge - w) / 2, w / 2 + (small ? 0 : 26)),
      da: line(pa), db: line(pb), wash: `${line(inside(pa))}L${inside(pb).reverse().map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`,
    };
  }, [a, b, lead, W, small]);

  const d = (p / 100) * g.reach, mid = W / 2, ky = g.H - (small ? 34 : 38), xa = g.cx - d, xb = g.cx + d, ty = g.top + (small ? 26 : 34), tx = small ? 12 : 18;
  const take = (v: number) => { held.current = true; setP(v); };
  const area = { x: -g.left, y: g.top, width: g.w, height: g.floor - g.top };
  return (
    <div ref={box} className="cm-stage">
      <input type="range" min={0} max={100} value={Math.round(p)} aria-label={t("keep.compare.slide")}
        aria-valuetext={t(p < 3 ? "keep.compare.together" : p > 97 ? "keep.compare.apart" : "keep.compare.partly")}
        onPointerDown={() => { held.current = true; }} onChange={(e) => take(Number(e.target.value))} style={{ left: mid - 24, width: g.reach + 48 }} />
      <svg width={W} height={g.H} viewBox={`0 0 ${W} ${g.H}`} aria-hidden>
        <defs>
          <pattern id={id} patternUnits="userSpaceOnUse" x={0} y={g.y0} width={5 * g.mm} height={5 * g.mm}>
            <path className="cm-minor" d={[1, 2, 3, 4].map((i) => `M${i * g.mm} 0V${5 * g.mm}M0 ${i * g.mm}H${5 * g.mm}`).join("")} />
            <path className="cm-major" d={`M0 0H${5 * g.mm}M0 0V${5 * g.mm}`} />
          </pattern>
        </defs>
        {[xa, xb].map((x, i) => (
          <g key={i} transform={`translate(${x} 0)`}><rect className="cm-paper" {...area} /><rect fill={`url(#${id})`} {...area} /><rect className="cm-edge" {...area} /></g>
        ))}
        <path d={g.wash} transform={`translate(${g.cx} 0)`} className="cm-wash" style={{ opacity: Math.max(0, 1 - p / 12) }} />
        <path d={g.da} transform={`translate(${xa} 0)`} className="cm-line-a" />
        <path d={g.db} transform={`translate(${xb} 0)`} className="cm-line-b" />
        <text className="cm-name cm-name-a" x={xa - g.left + tx} y={ty}>{names[0]}</text>
        <text className="cm-name" textAnchor="end" x={xb - g.left + g.w - tx} y={ty}>{names[1]}</text>
        <path d={`M${mid} ${ky}H${mid + g.reach}`} className="cm-rail" />
        <g transform={`translate(${mid + d} ${ky})`} className="cm-knob"><circle r="17" /><path d="M-4 -5L-9 0L-4 5M4 -5L9 0L4 5" /></g>
      </svg>
      <p className="cm-ends" aria-hidden>
        <button type="button" tabIndex={-1} onClick={() => take(0)}>{t("keep.compare.together")}</button>
        <button type="button" tabIndex={-1} onClick={() => take(100)}>{t("keep.compare.apart")}</button>
      </p>
    </div>
  );
}
