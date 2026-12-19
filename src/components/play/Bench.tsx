"use client";
/** The beat on the bench: one modelled heartbeat at true paper proportions (25 mm/s, 10 mm/mV, enlarged), with grips on
 *  the wave itself. Pull the P wave away and PR grows; pull the end of the QRS and it widens; lift the ST; stretch the T;
 *  push the next beat closer and the heart speeds up. The sliders below set the same numbers for keyboards and precision. */
import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULTS, LIMITS, beatVcg, type PlayParams } from "@/lib/play/generator";
import { LEADS_12, type Lead12 as Lead12Name } from "@/lib/play/dower";
import { Segmented } from "@/components/ui/Segmented";
import { useReducedMotion } from "@/components/see/hooks";

type GripKey = "pr" | "qrs" | "st" | "qt" | "hr";
type NumKey = keyof typeof LIMITS;
const GRIP: Record<GripKey, { name: string; hint: string; along: "x" | "y" }> = {
  pr: { name: "PR", hint: "Pull the small wave away", along: "x" },
  qrs: { name: "QRS", hint: "Stretch the spike", along: "x" },
  st: { name: "ST", hint: "Lift or press this part", along: "y" },
  qt: { name: "QT", hint: "Pull the last wave out", along: "x" },
  hr: { name: "Rate", hint: "Push the next beat", along: "x" },
};
const FS = 500;
const LEAD_CHOICES: Lead12Name[] = ["II", "V1", "V6"];
const snap = (k: NumKey, v: number) => {
  const [lo, hi, step] = LIMITS[k];
  return Math.min(hi, Math.max(lo, Math.round(v / step) * step));
};
const NUMS: NumKey[] = ["hr", "pr", "qrs", "qt", "st", "axis"];

/** The drawn beat eases to a new starting point; while a hand is on it, it follows the hand exactly. */
function useEased(target: PlayParams, direct: boolean, reduced: boolean): PlayParams {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  from.current = shown;
  useEffect(() => {
    if (direct || reduced || typeof requestAnimationFrame === "undefined") { setShown(target); return; }
    const a = from.current, t0 = performance.now();
    const far = NUMS.some((k) => Math.abs(a[k] - target[k]) > LIMITS[k][2] * 3);
    if (!far) { setShown(target); return; }
    let raf = requestAnimationFrame(function step(now) {
      const u = Math.min(1, (now - t0) / 620), e = 1 - (1 - u) ** 4, p = { ...target };
      for (const k of NUMS) p[k] = a[k] + (target[k] - a[k]) * e;
      setShown(u === 1 ? target : p);
      if (u < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [target, direct, reduced]);
  return shown;
}

export function Bench({ params, set, onDrag }: { params: PlayParams; set: (p: Partial<PlayParams>) => void; onDrag: (on: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null), reduced = useReducedMotion();
  const [W, setW] = useState(1200), [lead, setLead] = useState<Lead12Name>("II"), [held, setHeld] = useState<GripKey | "axis" | null>(null), [over, setOver] = useState<GripKey | null>(null);
  const start = useRef<{ x: number; y: number; v: number } | null>(null);
  const shown = useEased(params, held !== null, reduced);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const small = W < 720;
  const from = small ? -330 : -470, to = small ? 720 : 1430;
  const px = W / (to - from), mv = px * 400;             // 1 mV is as tall as 400 ms is wide, as on ECG paper
  const H = small ? 300 : Math.round(Math.min(560, 1.42 * mv)), y0 = Math.round(H * (small ? 0.68 : 0.72));
  const x = (ms: number) => (ms - from) * px;
  const rr = 60000 / shown.hr, j = LEADS_12.indexOf(lead);

  const beat = useMemo(() => beatVcg(shown, FS), [shown]);
  const ghost = useMemo(() => beatVcg(DEFAULTS, FS), []);
  const valueAt = (b: typeof beat, ms: number) => { const i = Math.round(((ms - b.fromMs) / 1000) * FS); return i < 0 || i >= b.leads[j].length ? 0 : b.leads[j][i]; };
  const moved = NUMS.some((k) => params[k] !== DEFAULTS[k]) || params.rhythm !== DEFAULTS.rhythm;

  const path = (f: (ms: number) => number) => {
    let d = "";
    for (let ms = from; ms <= to; ms += 1000 / FS) d += `${d ? "L" : "M"}${x(ms).toFixed(1)} ${(y0 - f(ms) * mv).toFixed(1)}`;
    return d;
  };
  const total = (ms: number) => valueAt(beat, ms) + valueAt(beat, ms - rr) + valueAt(beat, ms + rr);
  const trace = path(total);
  const before = useMemo(() => {
    let d = "";
    for (let ms = from; ms <= 700; ms += 1000 / FS) d += `${d ? "L" : "M"}${x(ms).toFixed(1)} ${(y0 - valueAt(ghost, ms) * mv).toFixed(1)}`;
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ghost, W, H, j]);
  const grid = useMemo(() => {
    let fine = "", bold = "";
    const s = 40 * px, x0 = x(0) % s;
    for (let k = 0, gx = x0; gx <= W; gx += s, k++) { const n = Math.round((gx - x(0)) / s); if (n % 5 === 0) bold += `M${gx.toFixed(1)} 0V${H}`; else fine += `M${gx.toFixed(1)} 0V${H}`; }
    for (let n = -Math.ceil(y0 / s); y0 + n * s <= H; n++) { const gy = y0 + n * s; if (gy < 0) continue; if (n % 5 === 0) bold += `M0 ${gy.toFixed(1)}H${W}`; else fine += `M0 ${gy.toFixed(1)}H${W}`; }
    return { fine, bold };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H, px]);

  const s = beat.shape, stAt = s.qrsOff + Math.max(18, (s.tOff - s.qrsOff) * (small ? 0.42 : 0.2));
  const rPeak = useMemo(() => { let b = 0, at = 40; for (let ms = 0; ms <= s.qrsOff; ms += 2) { const v = Math.abs(valueAt(beat, ms)); if (v > b) { b = v; at = ms; } } return at; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [beat, j]);
  const at: Partial<Record<GripKey, { ms: number; v: number }>> = {
    qrs: { ms: s.qrsOff, v: total(s.qrsOff) },
    st: { ms: stAt, v: total(stAt) },
    qt: { ms: s.tOff, v: total(s.tOff) },
  };
  if (s.pOn !== null) at.pr = { ms: s.pOn + 52, v: total(s.pOn + 52) };
  if (rr + rPeak < to - 10) at.hr = { ms: rr + rPeak, v: total(rr + rPeak) };

  const move = (k: GripKey, dx: number, dy: number, v0: number) => {
    const ms = dx / px;
    if (k === "pr") set({ pr: snap("pr", v0 - ms) });
    else if (k === "qrs") set({ qrs: snap("qrs", v0 + ms) });
    else if (k === "qt") set({ qt: snap("qt", v0 + ms) });
    else if (k === "st") set({ st: Number(snap("st", v0 - dy / mv).toFixed(2)) });
    else set({ hr: snap("hr", 60000 / Math.max(200, 60000 / v0 + ms)) });
  };
  const letGo = () => { start.current = null; setHeld(null); onDrag(false); };
  const near = held && held !== "axis" ? held : over;

  const brackets: { k: GripKey; a: number; b: number; text: string; row: number }[] = [
    ...(s.pOn !== null ? [{ k: "pr" as const, a: s.pOn, b: 0, text: `PR ${Math.round(shown.pr)} ms`, row: 0 }] : []),
    { k: "qrs", a: 0, b: s.qrsOff, text: `QRS ${Math.round(shown.qrs)} ms`, row: 0 },
    { k: "qt", a: 0, b: s.tOff, text: `QT ${Math.round(shown.qt)} ms`, row: 1 },
  ];

  return (
    <div className="bench bleed">
      <div className="bench-paper" ref={box} style={{ height: H + 78 }} data-held={held ?? undefined}>
        <svg viewBox={`0 0 ${W} ${H + 78}`} width={W} height={H + 78} aria-hidden>
          <rect x="0" y="0" width={W} height={H} className="bench-sheet" />
          <path d={grid.fine} className="bench-fine" /><path d={grid.bold} className="bench-bold" />
          {near && near !== "hr" && near !== "st" && brackets.filter((b) => b.k === near).map((b) => <rect key={b.k} x={x(b.a)} y={0} width={Math.max(1, x(b.b) - x(b.a))} height={H} className="bench-zone" />)}
          <path d={before} className="bench-before" data-on={moved ? "" : undefined} />
          <path d={trace} className="bench-trace" />
          {brackets.map((b) => {
            const a = Math.max(2, x(b.a)), z = Math.min(W - 2, x(b.b)), y = H + 16 + b.row * 34, wide = z - a > 96;
            return (
              <g key={b.k} className="bench-bracket" data-on={near === b.k ? "" : undefined}>
                <path d={`M${a} ${y - 7}V${y + 7}M${z} ${y - 7}V${y + 7}M${a} ${y}H${z}`} />
                {b.k === "pr" ? (a > 110 ? <text x={a - 8} y={y + 5} textAnchor="end">{b.text}</text> : <text x={Math.max(54, (a + z) / 2 - 8)} y={y + 24} textAnchor="middle">{b.text}</text>)
                  : b.k === "qrs" ? <text x={z + 9} y={y + 5}>{b.text}</text>
                    : <text x={wide ? (a + z) / 2 : z + 9} y={wide ? y + 21 : y + 5} textAnchor={wide ? "middle" : "start"}>{b.text}</text>}
              </g>
            );
          })}
        </svg>
        {(Object.keys(at) as GripKey[]).map((k) => {
          const g = at[k]!, vy = y0 - g.v * mv;
          return (
            <span key={k} className="grip" data-k={k} data-along={GRIP[k].along} data-on={held === k ? "" : undefined} data-edge={x(g.ms) < 84 ? "" : undefined} aria-hidden
              style={{ transform: `translate(${x(g.ms).toFixed(1)}px, ${Math.max(16, vy).toFixed(1)}px)` }}
              onPointerEnter={() => setOver(k)} onPointerLeave={() => setOver(null)}
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); start.current = { x: e.clientX, y: e.clientY, v: params[k] }; setHeld(k); onDrag(true); }}
              onPointerMove={(e) => { const c = start.current; if (c && held === k) move(k, e.clientX - c.x, e.clientY - c.y, c.v); }}
              onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo}>
              <i /><b>{held === k ? `${GRIP[k].name} ${k === "st" ? `${params.st > 0 ? "+" : ""}${params.st.toFixed(2)} mV` : k === "hr" ? `${Math.round(params.hr)} bpm` : `${Math.round(params[k])} ms`}` : GRIP[k].hint}</b>
            </span>
          );
        })}
        <div className="bench-tools">
          <Segmented<Lead12Name> label="Lead on the bench" size="sm" value={lead} onChange={setLead} options={LEAD_CHOICES.map((l) => ({ value: l, label: l }))} />
          {!small && <Compass axis={shown.axis} held={held === "axis"} onHold={(on) => { setHeld(on ? "axis" : null); onDrag(on); }} onTurn={(a) => set({ axis: snap("axis", a) })} />}
        </div>
      </div>
    </div>
  );
}

/** The heart's main direction, as a needle you can turn. 0 degrees points to the person's left, 90 to their feet. */
function Compass({ axis, held, onHold, onTurn }: { axis: number; held: boolean; onHold: (on: boolean) => void; onTurn: (deg: number) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const turn = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    let a = (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
    if (a < -120) a += 360;                               // the slider runs from -120 round to 180
    onTurn(a);
  };
  return (
    <div className="compass" aria-hidden data-on={held ? "" : undefined}>
      <svg ref={ref} viewBox="-70 -70 140 140" width="128" height="128"
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); onHold(true); turn(e); }}
        onPointerMove={(e) => { if (held) turn(e); }} onPointerUp={() => onHold(false)} onPointerCancel={() => onHold(false)} onLostPointerCapture={() => onHold(false)}>
        <circle r="54" className="compass-ring" />
        <path className="compass-usual" d={`M${54 * Math.cos(-Math.PI / 6)} ${54 * Math.sin(-Math.PI / 6)}A54 54 0 0 1 0 54`} />
        <path className="compass-ticks" d="M-60 0H-50 M60 0H50 M0 -60V-50 M0 60V50" />
        <g transform={`rotate(${axis.toFixed(1)})`}><path className="compass-needle" d="M-18 0H42 M33 -7L43 0L33 7" /></g>
        <circle r="3.2" className="compass-hub" />
      </svg>
      <p>Axis {Math.round(axis)}&deg;<span>Turn it</span></p>
    </div>
  );
}
