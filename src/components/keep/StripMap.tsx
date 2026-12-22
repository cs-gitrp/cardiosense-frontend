"use client";
/** The whole strip in true time, shown when it is longer than the screen. The paper above folds long gaps; this line
 *  does not. The window marks what is in view: drag it, or press anywhere, to go there. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "@/components/see/hooks";
import { dateKey } from "@/lib/keep/store";
import type { ReadingMeta } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { DAY } from "./ago";
import type { WatchDay } from "./LifeStrip";

/** Straight lines between known pairs, both lists rising. */
function along(x: number, xs: number[], ys: number[]): number {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < n; i++) if (x <= xs[i]) return xs[i] === xs[i - 1] ? ys[i] : ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  return ys[n - 1];
}

function calendarMarks(from: number, to: number): { at: number; text: string }[] {
  const a = new Date(from), out: { at: number; text: string }[] = [], months = (to - from) / DAY / 30.44, step = months > 22 ? 12 : months > 10 ? 3 : months > 4 ? 2 : 1;
  for (let y = a.getFullYear(), m = 0; ; m += step) {
    const d = new Date(y, m, 1), at = +d;
    if (at > to) break;
    if (at >= from) out.push({ at, text: d.getMonth() === 0 ? String(d.getFullYear()) : d.toLocaleDateString("en-GB", { month: "short" }) });
  }
  return out;
}

export function StripMap({ scroller, readings, days, from, to, chosen }: {
  scroller: React.RefObject<HTMLDivElement>; readings: ReadingMeta[]; days: WatchDay[]; from: number; to: number; chosen: string[];
}) {
  const t = useT(), reduced = useReducedMotion(), bar = useRef<HTMLDivElement>(null), win = useRef<HTMLSpanElement>(null), [long, setLong] = useState(false);
  const anchors = useRef<{ x: number[]; at: number[] }>({ x: [0], at: [from] }), span = Math.max(DAY, to - from);
  const marks = useMemo(() => calendarMarks(from, to), [from, to]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const roll = el.firstElementChild as HTMLElement;
    const paint = () => {
      if (!win.current) return;
      const left = el.scrollWidth - el.clientWidth + el.scrollLeft, { x, at } = anchors.current;   // the roll starts at its right end, so scrollLeft is 0 or less
      const a = (along(left, x, at) - from) / span, b = (along(left + el.clientWidth, x, at) - from) / span;
      const wide = Math.max(0.035, b - a), at0 = Math.min(1 - wide, Math.max(0, (a + b - wide) / 2));   // never too thin to see or grab
      win.current.style.transform = `translateX(${at0 * 100}%) scaleX(${wide})`;
    };
    const measure = () => {
      setLong(el.scrollWidth > el.clientWidth + 8);
      const base = roll.getBoundingClientRect().left, list = Array.from(roll.querySelectorAll<HTMLElement>("[data-at]"), (li) => {
        const r = li.getBoundingClientRect(), now = li.classList.contains("kp-now"), old = li.classList.contains("kp-gap");
        return { x: (now ? r.right : old ? r.left : (r.left + r.right) / 2) - base, at: Number(li.dataset.at) };
      }).sort((p, q) => p.x - q.x);
      anchors.current = { x: list.map((p) => p.x), at: list.map((p) => p.at) };
      paint();
    };
    measure();
    el.addEventListener("scroll", paint, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    ro?.observe(el); ro?.observe(roll);
    return () => { el.removeEventListener("scroll", paint); ro?.disconnect(); };
  }, [scroller, readings, days, from, span, long]);

  const go = (clientX: number, smooth: boolean) => {
    const el = scroller.current, r = bar.current?.getBoundingClientRect();
    if (!el || !r) return;
    const x = along(from + ((clientX - r.left) / r.width) * span, anchors.current.at, anchors.current.x);
    el.scrollTo({ left: x - el.clientWidth / 2 - (el.scrollWidth - el.clientWidth), behavior: smooth && !reduced ? "smooth" : "auto" });
  };
  const jump = (left: number) => scroller.current?.scrollTo({ left, behavior: reduced ? "auto" : "smooth" });
  if (!long) return null;
  const pos = (at: number) => `${(100 * (at - from)) / span}%`;
  return (
    <div className="kp-map">
      <div className="kp-map-say">
        <button type="button" className="kp-plain" onClick={() => jump(-(scroller.current?.scrollWidth ?? 0))}>{t("keep.strip.toFirst")}</button>
        <p>{t("keep.strip.map")}</p>
        <button type="button" className="kp-plain" onClick={() => jump(0)}>{t("keep.strip.toToday")}</button>
      </div>
      <div ref={bar} className="kp-map-bar" aria-hidden
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); go(e.clientX, true); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId) && e.buttons) go(e.clientX, false); }}>
        {marks.map((m) => <span key={m.at} className="kp-map-mark" style={{ left: pos(m.at) }}>{m.text}</span>)}
        <span className="kp-map-win" ref={win} />
        {days.map((d) => <i key={d.day} className="kp-map-watch" style={{ left: pos(Math.max(from, Date.parse(`${d.day}T12:00:00`))) }} />)}
        {readings.map((r) => <i key={r.id} data-picked={chosen.includes(r.id) || undefined} style={{ left: pos(dateKey(r)) }} />)}
        <i className="kp-map-now" />
      </div>
    </div>
  );
}
