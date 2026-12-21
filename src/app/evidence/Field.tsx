"use client";
/** Every test ECG as one dot. Choose a finding and the crowd sorts itself: caught, can't tell, missed, false alarms, and
 *  the rest. The counts are the served reader's own calls (GET /v1/failures); a dot's place inside its pile means nothing. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import type { FailureIndex, FailureSummary } from "@/lib/cardiosense/hood/api";
import { slugFor } from "@/lib/cardiosense/findings/slug";
import { int } from "@/lib/cardiosense/hood/format";
import { Popover } from "@/components/ui/Popover";
import { cssVar, useReducedMotion } from "@/components/see/hooks";

const FIRST = ["AFIB", "NORM", "IMI", "1AVB", "LVH", "CLBBB"];
type PileId = "caught" | "cant" | "missed" | "alarm" | "rest";
export type Piles = Record<PileId, number>;
const ORDER: PileId[] = ["caught", "cant", "missed", "alarm", "rest"];
const WORDS: Record<PileId, { name: string; about: string }> = {
  caught: { name: "Caught", about: "had it, called likely" },
  cant: { name: "Can’t tell", about: "had it, left open" },
  missed: { name: "Missed", about: "had it, called unlikely" },
  alarm: { name: "False alarms", about: "didn’t have it, called likely" },
  rest: { name: "Rightly not called", about: "didn’t have it" },
};

/** The five piles of one finding; they always add up to every test ECG. */
export function pilesOf(s: FailureSummary, n: number): Piles {
  const { missed, false_alarms: alarm, cant_tell_positives: cant } = s.counts;
  return { caught: s.positives - missed - cant, cant, missed, alarm, rest: n - s.positives - alarm };
}

type Spot = { x: number; y: number; r: number };
/** Discs whose area is the count, on one line (wide) or the crowd above its four small piles (phones). */
export function layoutPiles(p: Piles, w: number, h: number): { c: number; at: Record<PileId, Spot> } {
  const R = (id: PileId, c: number) => c * Math.sqrt(p[id]), at = {} as Record<PileId, Spot>;
  const row = (ids: PileId[], y: number, c: number, slot: number) => {
    const ws = ids.map((id) => Math.max(slot, 2 * R(id, c))), gap = Math.max(0, (w - ws.reduce((a, b) => a + b, 0)) / (ids.length + 1));
    let x = gap; ids.forEach((id, i) => { at[id] = { x: x + ws[i] / 2, y, r: R(id, c) }; x += ws[i] + gap; });
  };
  if (w >= 760) {
    const fits = (c: number) => ORDER.reduce((s, id) => s + Math.max(118, 2 * R(id, c)), 0) + 24 * 6 <= w && ORDER.every((id) => 2 * R(id, c) <= h);
    let c = 8.2; while (c > 2 && !fits(c)) c -= 0.1;
    row(ORDER, h / 2, c, 118);
    return { c, at };
  }
  const small = ORDER.slice(0, 4), slot = w / 4 - 6;
  const fits = (c: number) => small.reduce((s, id) => s + Math.max(slot, 2 * R(id, c)), 0) <= w && 2 * R("rest", c) <= Math.min(w * 0.94, h * 0.5) && small.every((id) => 2 * R(id, c) <= h * 0.27);
  let c = 6; while (c > 1.4 && !fits(c)) c -= 0.1;
  at.rest = { x: w / 2, y: Math.max(R("rest", c), 60), r: R("rest", c) };
  row(small, h * 0.74, c, slot);
  return { c, at };
}

export function Field({ index, n }: { index: FailureIndex; n: number }) {
  const reduced = useReducedMotion();
  const list = useMemo(() => index.statements.filter((s) => s.has_calls && s.positives > 0).sort((a, b) => a.name.localeCompare(b.name)), [index]);
  const [code, setCode] = useState(() => list.find((s) => s.code === "AFIB")?.code ?? list[0]?.code);
  const s = list.find((x) => x.code === code) ?? list[0], piles = useMemo(() => pilesOf(s, n), [s, n]);
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), [size, setSize] = useState({ w: 0, h: 0 });
  const dots = useRef<{ x: Float32Array; y: Float32Array; sx: Float32Array; sy: Float32Array; tx: Float32Array; ty: Float32Array; d: Float32Array; g: Uint8Array; was: Uint8Array; t0: number } | null>(null);
  const place = useMemo(() => (size.w ? layoutPiles(piles, size.w, size.h) : null), [piles, size]);

  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const read = () => setSize((o) => (o.w === el.clientWidth && o.h === el.clientHeight ? o : { w: el.clientWidth, h: el.clientHeight }));
    read(); if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = cv.current, ctx = c?.getContext("2d"); if (!c || !ctx || !place) return;
    const { w, h } = size, dpr = Math.min(2, window.devicePixelRatio || 1); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const first = !dots.current, D = (dots.current ??= { x: new Float32Array(n), y: new Float32Array(n), sx: new Float32Array(n), sy: new Float32Array(n), tx: new Float32Array(n), ty: new Float32Array(n), d: new Float32Array(n), g: new Uint8Array(n), was: new Uint8Array(n), t0: 0 });
    if (first) for (let i = 0; i < n; i++) { D.x[i] = Math.random() * w; D.y[i] = Math.random() * h; D.g[i] = 4; }
    // who goes where: sunflower packing, so a pile of any size is an even disc
    let i = 0;
    ORDER.forEach((id, k) => { const at = place.at[id]; for (let j = 0; j < piles[id]; j++, i++) { const r = place.c * Math.sqrt(j + 0.5) * 0.985, a = j * 2.399963; D.sx[i] = D.x[i]; D.sy[i] = D.y[i]; D.tx[i] = at.x + Math.cos(a) * r; D.ty[i] = at.y + Math.sin(a) * r; D.was[i] = D.g[i]; D.g[i] = k; D.d[i] = Math.random() * 520; } });
    D.t0 = performance.now() + (first ? 700 : 0);
        const inks = () => ["--pen", "--unsure-mark", "--ink", "--pen", "--unlikely-mark"].map((v) => cssVar(document.documentElement, v, "#888"));
    let col = inks(); const r0 = Math.max(1, place.c * 0.62);
    const mouse = { x: -999, y: -999, on: false }; let raf = 0, seen = true;
    const draw = (now: number) => {
      raf = 0; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      let moving = false; const path = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      for (let q = 0; q < i; q++) {
        const u = reduced ? 1 : Math.min(1, Math.max(0, (now - D.t0 - D.d[q]) / 950)), e = u * u * u * (u * (6 * u - 15) + 10);
        if (u < 1) moving = true;
        const dx = D.tx[q] - D.sx[q], dy = D.ty[q] - D.sy[q], bow = Math.sin(e * Math.PI) * 0.12;
        let x = D.sx[q] + dx * e - dy * bow, y = D.sy[q] + dy * e + dx * bow;
        const mx = x - mouse.x, my = y - mouse.y, dd = mx * mx + my * my;
        if (dd < 3600 && dd > 0.01) { const m = Math.sqrt(dd), f = ((60 - m) / 60) ** 2 * 22; x += (mx / m) * f; y += (my / m) * f; }
        D.x[q] = x; D.y[q] = y;
        const g = u > 0.35 ? D.g[q] : D.was[q], p = path[g], r = g === 1 || g === 3 ? r0 * 0.86 : r0; p.moveTo(x + r, y); p.arc(x, y, r, 0, 6.2832);
      }
      path.forEach((p, k) => {
        ctx.globalAlpha = k === 4 ? 0.62 : 1;
        if (k === 1 || k === 3) { ctx.strokeStyle = col[k]; ctx.lineWidth = Math.max(1, r0 * 0.42); ctx.stroke(p); } else { ctx.fillStyle = col[k]; ctx.fill(p); }
      });
      if (seen && (moving || mouse.on)) raf = requestAnimationFrame(draw);
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const move = (e: PointerEvent) => { if (reduced || e.pointerType === "touch") return; const b = c.getBoundingClientRect(); mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; mouse.on = true; go(); };
    const out = () => { mouse.on = false; mouse.x = mouse.y = -999; go(); };
    const el = box.current!; el.addEventListener("pointermove", move); el.addEventListener("pointerleave", out);
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); }); io?.observe(c);
    const mo = new MutationObserver(() => { col = inks(); go(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    go();
    return () => { cancelAnimationFrame(raf); raf = 0; el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", out); io?.disconnect(); mo.disconnect(); };
  }, [place, piles, n, reduced, size]);

  const quick = FIRST.map((c) => list.find((x) => x.code === c)).filter(Boolean) as FailureSummary[];
  return (
    <section className="ev-field" aria-labelledby="field-h">
      <div className="ev-pick">
        <h2 id="field-h" className="sr-only">One finding at a time</h2>
        <p className="label-mono">Sort them by</p>
        <div className="ev-quick">
          {quick.map((x) => <button key={x.code} type="button" aria-pressed={x.code === code} onClick={() => setCode(x.code)}>{x.name}</button>)}
          <Finder list={list} code={code} onPick={setCode} known={quick.some((x) => x.code === code)} />
        </div>
      </div>
      <div className="ev-dots" ref={box}>
        <canvas ref={cv} aria-hidden />
        {place && ORDER.map((id) => (
          <div key={id} className="ev-pile" data-id={id} data-none={piles[id] === 0 || undefined} aria-hidden
            style={{ transform: `translate(${place.at[id].x}px, ${size.w >= 760 ? size.h : id === "rest" ? place.at[id].y + place.at[id].r + 4 : size.h * 0.88}px)` }}>
            <b>{int(piles[id])}</b><span>{WORDS[id].name}</span><small>{WORDS[id].about}</small>
          </div>
        ))}
      </div>
      <div className="ev-told" aria-live="polite">
        <p>
          <b>{s.name}.</b> {int(s.positives)} of the {int(n)} test ECGs had it, by the cardiologists&rsquo; labels. The reader called {int(piles.caught)} of
          them likely, couldn&rsquo;t tell on {int(piles.cant)} and missed {int(piles.missed)}. It raised {int(piles.alarm)} false {piles.alarm === 1 ? "alarm" : "alarms"} among
          the other {int(n - s.positives)}.{s.positives < 10 && " With so few examples, these numbers could be far off."}
        </p>
        {(piles.missed + piles.alarm + piles.cant) > 0 && <Link href={`/evidence/${slugFor(s.code)}`} className="pen-link">See the ECGs it got wrong <ArrowRight size={15} className="inline" aria-hidden /></Link>}
      </div>
    </section>
  );
}

function Finder({ list, code, onPick, known }: { list: FailureSummary[]; code?: string; onPick: (c: string) => void; known: boolean }) {
  const [q, setQ] = useState(""), needle = q.trim().toLowerCase();
  const rows = list.filter((s) => !needle || s.name.toLowerCase().includes(needle) || s.code.toLowerCase().includes(needle));
  return (
    <Popover label="Every finding with test examples" trigger={({ props }) => (
      <button type="button" {...props} aria-pressed={!known} className="ev-more"><Search size={15} aria-hidden /> {known ? `All ${list.length}` : list.find((x) => x.code === code)?.name}</button>
    )}>
      <label className="block"><span className="sr-only">Find a finding</span><input className="field" placeholder="Find a finding" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <ul className="ev-find">
        {rows.map((s) => <li key={s.code}><button type="button" aria-pressed={s.code === code} onClick={() => { onPick(s.code); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); }}><span>{s.name}</span><small>{int(s.positives)}</small></button></li>)}
        {!rows.length && <li className="ev-none">No finding matches “{q}”.</li>}
      </ul>
    </Popover>
  );
}
