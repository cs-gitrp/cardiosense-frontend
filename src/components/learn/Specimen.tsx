"use client";
/** The specimen: this finding's real beat laid over a usual one, and slid apart by hand. Findings that live in the
 *  spacing between beats (AS_STRIP) run as two strips instead, with the gaps marked. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { EcgData } from "@/components/ecg";
import { useReducedMotion } from "@/components/see/hooks";
import { examplesFor } from "@/lib/cardiosense/findings/atlas";
import { buildSee, median, type Lead, type SeeData } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";
import { AS_STRIP, specimenFor } from "./beats";
import { useEcg } from "./useEcg";

// The usual ECG: PTB-XL 57, reported normal. The same record as the /read demo, from the same 100 Hz release as every
// example, so both lines carry the same detail.
const USUAL = "/atlas/norm/57.json";
const OTHER_NORMAL = 79;   // a normal ECG is laid over a second normal one
// Beats rest on the flat stretch just before the main spike. WPW has none (its spike starts early, off the P wave), so
// that one rests on the line before its P wave.

type Ok = Extract<SeeData, { ok: true }>;
const see = (d: EcgData) => buildSee({ display: { ...d, units: "mV" }, measurements: { ok: false } });

export function Specimen({ code }: { code: string }) {
  const t = useT(), [attempt, setAttempt] = useState(0);
  const normal = code === "NORM", s = specimenFor(code), strip = code in AS_STRIP, id = normal ? OTHER_NORMAL : s?.id;
  const ex = examplesFor(code).find((e) => e.ecg_id === id), lead = (s?.lead ?? "II") as Lead;
  const a = useEcg(ex && USUAL, attempt), b = useEcg(ex?.path, attempt);
  const usual = useMemo(() => (a.k === "ok" ? see(a.data) : null), [a]), mine = useMemo(() => (b.k === "ok" ? see(b.data) : null), [b]);
  if (!ex) return null;
  const failed = a.k === "error" || b.k === "error", ready = usual?.ok && mine?.ok && usual.mb.leads[lead] && mine.mb.leads[lead];
  return (
    <section className="sp" aria-labelledby="sp-h">
      <h2 id="sp-h" className="sr-only">{t(normal ? "learn.specimen.titleNormal" : strip ? "learn.specimen.titleStrip" : "learn.specimen.title")}</h2>
      {ready ? (strip ? <Strips usual={usual as Ok} mine={mine as Ok} lead={lead} /> : <Over usual={usual as Ok} mine={mine as Ok} lead={lead} normal={normal} early={code === "WPW"} />) : (
        <div className="sp-paper sp-wait" role={failed ? "alert" : "status"}>
          <p>{t(failed ? "learn.specimen.failed" : usual && mine ? "learn.specimen.noBeat" : "learn.specimen.loading")}</p>
          {failed && <button type="button" className="btn-secondary" onClick={() => setAttempt((n) => n + 1)}>{t("learn.specimen.retry")}</button>}
        </div>
      )}
      <div className="sp-say">
        <p>{t(normal ? "learn.specimen.peopleNormal" : "learn.specimen.people", { id: id ?? "", lead })}</p>
        <p>{t(normal ? "learn.specimen.howNormal" : strip ? "learn.specimen.howStrip" : "learn.specimen.how")}</p>
      </div>
    </section>
  );
}

function useWidth(start: number) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(start);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width)))); ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

type P = [number, number];
/** A smooth line through every sample (Catmull-Rom): 100 samples a second would show corners at this size. */
function curve(p: P[]): string {
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
    d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return d;
}
const range = (...ys: ArrayLike<number>[]) => { let up = 0.3, dn = 0.15; for (const y of ys) for (let i = 0; i < y.length; i++) { up = Math.max(up, y[i]); dn = Math.max(dn, -y[i]); } return { up, dn }; };
const paper = (mm: number, x: number, y: number): React.CSSProperties => ({ ["--mm" as string]: `${mm}px`, backgroundPosition: `${x}px ${y}px` });

/** Two typical beats, lined up at the main spike. The handle hangs from this one: pull it and the beats come apart. */
function Over({ usual, mine, lead, normal, early }: { usual: Ok; mine: Ok; lead: Lead; normal: boolean; /** set on the line before the P wave */ early: boolean }) {
  const t = useT(), reduced = useReducedMotion(), [box, W] = useWidth(780), [p, setP] = useState(100), moved = useRef(false);
  // they arrive side by side and come together once, which shows what the handle does
  useEffect(() => {
    if (moved.current) return;
    if (reduced) { setP(0); return; }
    let raf = 0; const t0 = performance.now() + 900;
    const go = (now: number) => {
      if (moved.current) return;
      const k = Math.min(1, Math.max(0, (now - t0) / 1300)); setP(100 * (1 - k) ** 4);
      if (k < 1) raf = requestAnimationFrame(go); else setP(0);
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  const small = W < 620, g = useMemo(() => {
    const u = usual.mb, m = mine.mb, yu = u.leads[lead]!, rest = early ? median(m.leads[lead]!.slice(0, 7)) : 0, ym = m.leads[lead]!.map((v) => v - rest), { up, dn } = range(yu, ym);
    const H = small ? 430 : 600, top = small ? 66 : 84, foot = small ? 92 : 104, pre = Math.max(u.preMs, m.preMs) / 1000, post = Math.max(u.postMs, m.postMs) / 1000;
    const mm = Math.min(W / ((pre + post) * 25 * 1.35), (H - top - foot) / ((up + dn) * 10)), pps = 25 * mm;
    const y0 = top + (H - top - foot - (up + dn) * 10 * mm) / 2 + up * 10 * mm, x0 = W / 2 - ((post - pre) / 2) * pps * 0.8;
    const pts = (y: Float64Array, b: typeof u): P[] => Array.from(y, (v, i) => [((i - b.pre) / b.fs) * pps, y0 - v * 10 * mm]);
    const pu = pts(yu, u), pm = pts(ym, m), a = Math.max(pu[0][0], pm[0][0]), z = Math.min(pu[pu.length - 1][0], pm[pm.length - 1][0]);
    const inside = (q: P[]) => q.filter(([x]) => x >= a - 0.1 && x <= z + 0.1);
    return { H, mm, y0, x0, reach: Math.min(W * 0.27, W - x0 - 0.43 * pps), back: Math.min(W * 0.27, x0 - 0.22 * pps), du: curve(pu), dm: curve(pm), wash: `${curve(inside(pu))}L${inside(pm).reverse().map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z` };
  }, [usual, mine, lead, W, small, early]);

  const ux = g.x0 - (p / 100) * g.back, mx = g.x0 + (p / 100) * g.reach, ky = g.H - (small ? 40 : 46);
  return (
    <div ref={box} className="sp-paper" style={paper(g.mm, g.x0, g.y0)}>
      <input type="range" min={0} max={100} step={1} value={Math.round(p)} aria-label={t("learn.specimen.slide")}
        aria-valuetext={t(p < 3 ? "learn.specimen.together" : p > 97 ? "learn.specimen.apart" : "learn.specimen.between")}
        onPointerDown={() => { moved.current = true; }} onChange={(e) => { moved.current = true; setP(Number(e.target.value)); }} style={{ left: g.x0 - 24, width: g.reach + 48 }} />
      <svg width={W} height={g.H} viewBox={`0 0 ${W} ${g.H}`} aria-hidden>
        <path d={g.wash} transform={`translate(${g.x0} 0)`} className="sp-wash" style={{ opacity: Math.max(0, 1 - p / 14) }} />
        <g transform={`translate(${ux} 0)`}><path d={g.du} className="sp-usual" /></g>
        <text x={Math.max(ux - 14, small ? 122 : 144)} y={small ? 34 : 44} textAnchor="end" className="sp-name sp-name-usual">{t("learn.specimen.usual")}</text>
        <g transform={`translate(${mx} 0)`}>
          <path d={`M0 ${small ? 18 : 26}V${ky}`} className="sp-hang" />
          <path d={g.dm} className="sp-mine" />
          <text x={14} y={small ? 34 : 44} className="sp-name">{t(normal ? "learn.specimen.other" : "learn.specimen.this")}</text>
        </g>
        <path d={`M${g.x0} ${ky}H${g.x0 + g.reach}`} className="sp-rail" />
        <g transform={`translate(${mx} ${ky})`} className="sp-knob"><circle r="17" /><path d="M-4 -5L-9 0L-4 5M4 -5L9 0L4 5" /></g>
      </svg>
      <p className="sp-ends" aria-hidden><button type="button" tabIndex={-1} onClick={() => { moved.current = true; setP(0); }}>{t("learn.specimen.together")}</button><button type="button" tabIndex={-1} onClick={() => { moved.current = true; setP(100); }}>{t("learn.specimen.apart")}</button></p>
    </div>
  );
}

/** Two whole recordings under one pen, at one speed, with every gap between beats measured off underneath. */
function Strips({ usual, mine, lead }: { usual: Ok; mine: Ok; lead: Lead }) {
  const t = useT(), reduced = useReducedMotion(), [box, W] = useWidth(780), [now, setNow] = useState(0), [on, setOn] = useState(false);
  const secs = Math.min(usual.set.seconds, mine.set.seconds), seen = useRef(true), touched = useRef(false);
  useEffect(() => { if (reduced) { setOn(false); setNow(secs); } else if (!touched.current) setOn(true); }, [reduced, secs]);
  useEffect(() => {
    if (!on || (reduced && !touched.current)) return;
    let raf = 0, last = 0;
    const go = (at: number) => { const dt = Math.min(0.05, (at - (last || at)) / 1000); last = at; if (seen.current) setNow((n) => (n + dt >= secs ? 0 : n + dt)); raf = requestAnimationFrame(go); };
    raf = requestAnimationFrame(go);
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen.current = e.isIntersecting; }); if (box.current) io?.observe(box.current);
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [on, secs, box, reduced]);

  const small = W < 620, g = useMemo(() => {
    const mm = W / ((small ? 3 : 4.7) * 25), pps = 25 * mm;
    const make = (d: Ok, top: number) => {
      const x = d.set.leads[lead]!, beats = d.rhythm.beats.map((b) => b.sample), lv = beats.map((s) => x[Math.max(0, s - 8)]).sort((a, b) => a - b), zero = lv[lv.length >> 1] ?? 0;
      const y = Array.from(x, (v) => v - zero), { up, dn } = range(y), y0 = top + up * 10 * mm;
      return { y0, up: up * 10 * mm, end: y0 + dn * 10 * mm, d: curve(y.map((v, i) => [(i / d.set.fs) * pps, y0 - v * 10 * mm])), at: beats.map((s) => s / d.set.fs) };
    };
    const head = small ? 62 : 74, room = small ? 104 : 116, need = make(mine, make(usual, head).end + room).end + 112, H = Math.max(small ? 440 : 600, need), air = (H - need) / 3;
    const a = make(usual, head + air), b = make(mine, a.end + room + air);
    return { mm, pps, rows: [a, b], H };
  }, [usual, mine, lead, W, small]);

  const pen = now * g.pps, slide = Math.max(0, Math.min(pen - W * 0.62, secs * g.pps - W)), names = [t("learn.specimen.usualStrip"), t("learn.specimen.this")];
  const lines = useMemo(() => g.rows.map((r, i) => <path key={i} d={r.d} />), [g]);
  return (
    <div ref={box} className="sp-paper sp-strips" style={paper(g.mm, -slide, g.rows[0].y0)}>
      <svg width={W} height={g.H} viewBox={`0 0 ${W} ${g.H}`} aria-hidden>
        <defs><clipPath id="sp-done"><rect x="0" y="0" width={pen} height={g.H} /></clipPath></defs>
        <g transform={`translate(${-slide} 0)`}>
          <g className="sp-faint">{lines}</g>
          <g className="sp-done" clipPath="url(#sp-done)">{lines}</g>
          {g.rows.map((r, i) => (
            <g key={i} className="sp-gaps">
              {r.at.slice(1).map((z, k) => {
                const x1 = r.at[k] * g.pps, x2 = z * g.pps, y = r.end + 30;
                return <g key={k} data-past={now >= z ? "" : undefined}><path d={`M${x1 + 3} ${y - 6}v12M${x2 - 3} ${y - 6}v12M${x1 + 3} ${y}H${x2 - 3}`} />{x2 - x1 > 40 && <text x={(x1 + x2) / 2} y={y + 21} textAnchor="middle">{(z - r.at[k]).toFixed(2)}</text>}</g>;
              })}
            </g>
          ))}
          <path d={`M${pen} 0V${g.H - 62}`} className="sp-pen" />
        </g>
        {g.rows.map((r, i) => <text key={i} x={small ? 20 : 26} y={r.y0 - Math.max(30, r.up) - (small ? 16 : 22)} className={i ? "sp-name" : "sp-name sp-name-usual"}>{names[i]}</text>)}
        <path d={`M24 ${g.H - 34}H${W - 24}`} className="sp-rail" />
        <g transform={`translate(${24 + (now / secs) * (W - 48)} ${g.H - 34})`} className="sp-knob"><circle r="13" /></g>
      </svg>
      <input type="range" min={0} max={Math.round(secs * 10)} step={1} value={Math.round(now * 10)} aria-label={t("learn.specimen.scrub")} aria-valuetext={t("learn.specimen.time", { s: now.toFixed(1) })}
        onChange={(e) => { touched.current = true; setOn(false); setNow(Number(e.target.value) / 10); }} />
      <button type="button" className="sp-play" onClick={() => { touched.current = true; if (!on && now >= secs - 0.05) setNow(0); setOn(!on); }} aria-label={t(on ? "learn.specimen.pause" : "learn.specimen.play")}>{on ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}</button>
    </div>
  );
}
