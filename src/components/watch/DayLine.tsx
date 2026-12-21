"use client";
/** A day as a line of twenty-four hours, night to night. Every strip stands where its hour was, as a small beat; the same
 *  strips are listed as links below, so the line is a picture and not the only way in. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { stripStatus, stripTime } from "@/lib/watch/strip";
import type { StripMeta } from "@/lib/watch/types";

const BEAT = "M0 14H5L7 11L9 14H11L13 2L15.5 19L17 14H20C22 14 23 10.5 25 10.5S28 14 30 14H34";
/** Hours since midnight on the watch's own clock, from "21:10". */
export function hourOf(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  return m ? Number(m[1]) + Number(m[2]) / 60 : null;
}
/** Marks nearer than `gap` hours stand on higher steps, so none hides another. */
export function steps(hours: number[], gap = 0.9): number[] {
  const last: number[] = [];
  return hours.map((h) => { let k = 0; while (last[k] != null && Math.abs(h - last[k]) < gap) k++; last[k] = h; return k; });
}

function Hours() {
  return <>{[[0, "midnight"], [6, "6 am"], [12, "noon"], [18, "6 pm"], [24, "midnight"]].map(([h, w]) => <span key={h} style={{ left: `${(Number(h) / 24) * 100}%` }}>{w}</span>)}</>;
}

export function DayLine({ strips }: { strips: StripMeta[] }) {
  const at = strips.map((m) => ({ m, h: hourOf(stripTime(m.recorded) ?? "") })).filter((x): x is { m: StripMeta; h: number } => x.h != null).sort((a, b) => a.h - b.h);
  if (!at.length) return null;
  const up = steps(at.map((x) => x.h)), tall = Math.max(...up);
  return (
    <div className="dl" aria-hidden style={{ ["--tall" as string]: tall }}>
      <div className="dl-line"><Hours /></div>
      {at.map(({ m, h }, i) => (
        <Link key={m.id} tabIndex={-1} href={`/my-heart/watch/s/${encodeURIComponent(m.id)}`} className="dl-mark" data-status={stripStatus(m)} style={{ left: `${(h / 24) * 100}%`, ["--up" as string]: up[i] }}>
          <svg viewBox="0 0 34 21"><path d={BEAT} /></svg>
        </Link>
      ))}
    </div>
  );
}

/** No strips yet: today's own line, with now on it, waiting. */
export function EmptyDay({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => { const d = new Date(); setNow(d.getHours() + d.getMinutes() / 60); };
    tick(); const id = window.setInterval(tick, 30_000); return () => window.clearInterval(id);
  }, []);
  return (
    <section className="wt-empty">
      <div className="dl" data-big="" aria-hidden>
        <div className="dl-line"><Hours /></div>
        {now != null && <i className="dl-now" style={{ left: `${(now / 24) * 100}%` }}><svg viewBox="0 0 34 21"><path d={BEAT} pathLength={1} /></svg><b>now</b></i>}
      </div>
      <h2 className="display-m">{title}</h2>
      <p className="lede">{body}</p>
      {children}
    </section>
  );
}
