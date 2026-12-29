"use client";
/** The two sides on one scale, and the difference between them under it, on that same scale: the second side's average
 *  is "no difference", so where the caliper stands and what it spans can be read straight off the dots above. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { amount, eachFor, unitOf, type Answer as A, type Said, type Side } from "@/lib/keep/experiment";
import type { Experiment } from "@/lib/keep/types";
import { ticks } from "@/lib/watch/trends";
import { Beat, clockOf, hrefOf, shortUnit, whenOf, type Piece, type Shown } from "./cards";

const DOT = 16, ZONE = 62;
const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
const signed = (v: number) => `${v < 0 ? "−" : "+"}${amount(v)}`;

/** Dots that would touch are laid side by side, up and down from the middle of the row. */
function lanes(x: number[], px: number): number[] {
  const at = x.map((v, i) => [v * px, i] as const).sort((a, b) => a[0] - b[0]), last: number[] = [], out: number[] = [];
  for (const [p, i] of at) {
    let k = 0;
    while (last[k] != null && p - last[k] < DOT + 1) k++;
    last[k] = p;
    out[i] = k % 2 ? -(k + 1) / 2 : k / 2;
  }
  return out;
}

export function Answer({ e, a, said, from, still, pieces, story }: {
  e: Pick<Experiment, "measure" | "sides" | "design" | "each">; a: A; said: Said;
  /** Where each card lay when it was turned over: the dots start there. Null shows the finished picture. */
  from: Map<string, DOMRect> | null; still: boolean; pieces: Record<string, Piece>;
  /** Links back to the readings (left out where the readings aren't this person's own). */
  story?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null), head = useRef<HTMLHeadingElement>(null);
  const [w, setW] = useState(600), [on, setOn] = useState<string | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(([x]) => setW(Math.max(240, x.contentRect.width)));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const g = useMemo(() => {
    const all = [...a.values[0], ...a.values[1], a.b + a.lo, a.b + a.hi, a.b], lo = Math.min(...all), hi = Math.max(...all), pad = Math.max(4, (hi - lo) * 0.07);
    return { lo: lo - pad, hi: hi + pad };
  }, [a]);
  const x = (v: number) => (v - g.lo) / (g.hi - g.lo), pc = (v: number) => `${(x(v) * 100).toFixed(3)}%`;
  const ups = [0, 1].map((s) => lanes(a.values[s].map(x), w));
  const deep = Math.max(...ups.flat().map(Math.abs)), zone = Math.max(ZONE, (2 * deep + 1) * (DOT + 2) + 18);
  const y = (s: Side, i: number) => zone / 2 + ups[s][i] * (DOT + 2);
  const run = !!from && !still;

  useLayout(() => {
    if (!from) return;
    head.current?.focus({ preventScroll: true });
    if (!run || !box.current?.animate) return;
    let k = 0;
    box.current.querySelectorAll<HTMLElement>("[data-dot]").forEach((el) => {
      const r = from.get(el.dataset.dot!), to = el.getBoundingClientRect();
      if (!r) return;
      const dx = r.left + r.width / 2 - to.left - to.width / 2, dy = r.top + r.height / 2 - to.top - to.height / 2;
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${(r.width / to.width).toFixed(2)})`, borderRadius: "14%" }, { transform: "none", borderRadius: "50%" }],
        { duration: 760, delay: 26 * k++, easing: "cubic-bezier(.2, .9, .25, 1)", fill: "backwards" });
    });
    // once, when the cards become dots
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const u = shortUnit(e.measure), wide = x(a.b + a.hi) - x(a.b + a.lo), close = wide * w < 96;
  const hot = on ? ([0, 1] as Side[]).flatMap((s) => a.cards[s].map((c, i) => ({ c: c as Shown, s, i }))).find((d) => d.c.ref === on) : null;
  const need = a.verdict || !a.gap ? null : eachFor(Math.abs(a.gap), a.spread, e.design);
  return (
    <div className="xp-answer" data-run={run || undefined} data-verdict={a.verdict ?? "none"}>
      <div className="xp-words">
        <h2 ref={head} tabIndex={-1} className="display-m">{said.head}</h2>
        <div>
          <p className="lede">{said.by}</p>
          <p className="lede">{said.range}</p>
          {!a.verdict && need != null && need > e.each && <p className="xp-need">If the difference really is about {amount(a.gap)}, it would take around {need} each way to see it.</p>}
        </div>
      </div>
      <div className="xp-plot" ref={box} style={{ "--zone": `${zone}px` } as React.CSSProperties} role="group" aria-label={`Every reading on one scale. ${e.sides[0]}: average ${Math.round(a.a)}. ${e.sides[1]}: average ${Math.round(a.b)}. The table below has every number.`}>
        {([0, 1] as Side[]).map((s) => (
          <div key={s} className="xp-row" data-side={s}>
            <p><b>{e.sides[s]}</b><span>average {Math.round(s ? a.b : a.a)} {u}</span></p>
            <div style={{ height: zone }}>
              <i className="xp-mean" style={{ left: pc(s ? a.b : a.a) }} aria-hidden />
              {a.cards[s].map((c, i) => {
                const shown = c as Shown, href = story ? hrefOf(shown) : null;
                const p = {
                  className: "xp-dot", "data-dot": c.ref, style: { left: pc(c.value), top: y(s, i) }, "aria-label": `${c.value} ${unitOf(e.measure)}, ${whenOf(shown)}`,
                  onPointerEnter: () => setOn(c.ref), onPointerLeave: () => setOn(null), onFocus: () => setOn(c.ref), onBlur: () => setOn(null),
                };
                return href ? <Link key={c.ref} href={href} {...p} /> : <span key={c.ref} role="img" tabIndex={0} {...p} />;
              })}
              {hot && hot.s === s && (
                <span className="xp-tip" style={{ left: `clamp(74px, ${pc(hot.c.value)}, calc(100% - 74px))`, top: y(s, hot.i) }} aria-hidden>
                  <b>{hot.c.value} <small>{u}</small></b>
                  {pieces[hot.c.ref] && <Beat piece={pieces[hot.c.ref]} />}
                  <span>{hot.c.day ? whenOf(hot.c) : clockOf(hot.c) || whenOf(hot.c)}</span>
                </span>
              )}
            </div>
          </div>
        ))}
        {e.design === "pairs" && (
          <svg className="xp-ties" viewBox={`0 0 100 ${2 * zone + 34}`} preserveAspectRatio="none" style={{ height: 2 * zone + 34 }} aria-hidden>
            {a.values[0].map((v, i) => <line key={i} x1={x(v) * 100} y1={y(0, i)} x2={x(a.values[1][i]) * 100} y2={zone + 34 + y(1, i)} />)}
          </svg>
        )}
        <div className="xp-axis" aria-hidden>
          {ticks(g.lo, g.hi, Math.min(6, Math.floor(w / 90))).map((v) => <span key={v} style={{ left: pc(v) }}>{v}</span>)}
        </div>
        <div className="xp-gap">
          <p><b>The difference</b><span>on the same scale</span></p>
          <div>
            <span className="xp-caliper" style={{ left: pc(a.b + a.lo), width: `${(wide * 100).toFixed(3)}%` }} role="img" aria-label={`Difference ${signed(a.gap)} ${unitOf(e.measure)}, 95% interval ${signed(a.lo)} to ${signed(a.hi)}`}>
              <b>{signed(a.gap)}</b>
              {close ? <small className="xp-both">{signed(a.lo)} to {signed(a.hi)}</small> : <><small>{signed(a.lo)}</small><small>{signed(a.hi)}</small></>}
            </span>
          </div>
        </div>
        <i className="xp-drop" style={{ left: pc(a.a) }} aria-hidden />
        <i className="xp-zero" style={{ left: pc(a.b) }} aria-hidden><span>no difference</span></i>
      </div>
    </div>
  );
}
