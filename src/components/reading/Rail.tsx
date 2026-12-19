"use client";
import { useEffect, useState } from "react";

export type Stop = { id: string; name: string };

/** The reading's chapters, at the bottom of the screen like the home page's. A needle marks where you are. */
export function Rail({ stops, children }: { stops: Stop[]; /** CardioBot's button, at the end of the rail */ children?: React.ReactNode }) {
  const [at, setAt] = useState(stops[0]?.id), [show, setShow] = useState(true), [here, setHere] = useState(stops);
  useEffect(() => {
    const els = stops.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e && e.offsetHeight > 8);
    setHere(stops.filter((s) => els.some((e) => e.id === s.id)));
    let raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const mid = window.innerHeight * 0.42; let cur = els[0]?.id;
        for (const e of els) if (e.getBoundingClientRect().top <= mid) cur = e.id;
        const foot = document.querySelector(".cs-foot")?.getBoundingClientRect().top ?? Infinity;
        setAt(cur); setShow(foot > window.innerHeight - 40);
      });
    };
    on(); window.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, [stops]);
  return (
    <nav className="rd-rail" aria-label="Parts of this reading" data-show={show ? "" : undefined}>
      {here.map((s) => <a key={s.id} href={`#${s.id}`} tabIndex={show ? 0 : -1} aria-current={at === s.id ? "true" : undefined}>{s.name}</a>)}
      {children}
    </nav>
  );
}
