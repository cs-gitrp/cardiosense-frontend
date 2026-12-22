"use client";
/** One day as a horizon along the bottom of the screen: the sun climbs and sets as you read down the page, then the
 *  moon takes over. Each habit is a mark on the line, and a way to jump to it. */
import { useEffect, useRef, useState } from "react";

export type Stop = { id: string; hour: number; name: string };

const FROM = 6, TO = 24, RISE = 6, SET = 18.75, MOONSET = 30;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const pct = (hour: number) => ((hour - FROM) / (TO - FROM)) * 100;
/** Height above the horizon, 0 to 1, for a body that rises at `a` and sets at `b`; negative is below it. */
const height = (hour: number, a: number, b: number) => (hour < a || hour > b ? -0.3 : Math.sin(((hour - a) / (b - a)) * Math.PI));

export function DayLine({ stops }: { stops: Stop[] }) {
  const nav = useRef<HTMLElement>(null), sun = useRef<HTMLSpanElement>(null), moon = useRef<HTMLSpanElement>(null), done = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState(stops[0].id);
  useEffect(() => {
    const els = stops.map((s) => document.getElementById(s.id));
    let raf = 0;
    const place = () => {
      raf = 0;
      const mid = window.innerHeight * 0.45;
      const ys = els.map((e) => { const r = e?.getBoundingClientRect(); return r ? r.top + r.height / 2 : 0; });
      // the hour under the middle of the screen, read between the two nearest habits
      let hour = stops[0].hour - clamp((ys[0] - mid) / window.innerHeight) * 0.9, i = 0;
      for (let k = 0; k < stops.length - 1; k++) {
        if (ys[k] <= mid) { i = k; hour = stops[k].hour + (stops[k + 1].hour - stops[k].hour) * clamp((mid - ys[k]) / Math.max(1, ys[k + 1] - ys[k])); }
      }
      const last = stops.length - 1;
      if (ys[last] <= mid) { i = last; hour = stops[last].hour + clamp((mid - ys[last]) / window.innerHeight) * 1.2; }
      else if (Math.abs(ys[i + 1] - mid) < Math.abs(ys[i] - mid)) i += 1;
      setAt(stops[i].id);
      const set = (el: HTMLElement | null, h: number) => {
        if (!el) return;
        el.style.left = `${pct(hour)}%`;
        el.style.transform = `translate(-50%, ${(-h * 46 + 2).toFixed(1)}px)`;
        el.style.opacity = String(clamp(h * 6 + 0.9));
      };
      set(sun.current, height(hour, RISE, SET));
      set(moon.current, height(hour, SET, MOONSET));
      if (done.current) done.current.style.transform = `scaleX(${clamp(pct(hour) / 100)})`;
      const foot = document.querySelector(".cs-foot")?.getBoundingClientRect().top ?? Infinity;
      nav.current?.toggleAttribute("data-away", foot < window.innerHeight);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(place); };
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, [stops]);
  return (
    <nav ref={nav} className="hb-line" aria-label="Habits through the day">
      <div className="hb-sky" aria-hidden>
        <span className="hb-sun" ref={sun} />
        <span className="hb-moon" ref={moon} />
      </div>
      <div className="hb-horizon">
        <span className="hb-done" ref={done} aria-hidden />
        {stops.map((s) => (
          <a key={s.id} href={`#${s.id}`} style={{ left: `${pct(s.hour)}%` }} aria-current={at === s.id ? "true" : undefined}><span>{s.name}</span></a>
        ))}
      </div>
    </nav>
  );
}
