"use client";
/** The strips over weeks: heart rate (average with its lowest-to-highest line, against the usual 60-100 resting band)
 *  and extra beats a minute, on one shared time line; the watch's own verdicts in a sentence. One series per chart, so
 *  no legend; hover finds the nearest strip; a table view carries every number. */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { StripMeta } from "@/lib/watch/types";
import { labelSentence, ticks, trendsOf, type TrendPoint, type Trends as T } from "@/lib/watch/trends";

const H = 150, PAD = { l: 40, r: 12, t: 12, b: 22 };
const when = (t: number, withYear: boolean) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });

function useWidth<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [w, setW] = useState(320);   // a safe start: the chart must never set its own container's width
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}

export function Trends({ strips }: { strips: StripMeta[] }) {
  const t = useMemo(() => trendsOf(strips), [strips]);
  const [table, setTable] = useState(false);
  if (!t) return null;
  return (
    <section className="wt-trends" aria-labelledby="wt-trends-h">
      <div className="wt-trends-head">
        <h2 id="wt-trends-h" className="title-item">Over the weeks</h2>
        <button type="button" className="pen-link" aria-pressed={table} onClick={() => setTable((v) => !v)}>{table ? "Show the charts" : "Show as a table"}</button>
      </div>
      <p className="wt-trends-fine">Each mark is one strip you chose to record, not a record of the whole day. {labelSentence(t)}</p>
      {table ? <Table t={t} /> : <Charts t={t} />}
    </section>
  );
}

function Charts({ t }: { t: T }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hot, setHot] = useState<TrendPoint | null>(null);
  const years = new Date(t.from).getFullYear() !== new Date(t.to).getFullYear();
  const span = Math.max(1, t.to - t.from), pad = span * 0.04;
  const x = (at: number) => PAD.l + ((at - t.from + pad) / (span + 2 * pad)) * (w - PAD.l - PAD.r);
  const near = (px: number) => t.points.reduce((b, p) => (Math.abs(x(p.at) - px) < Math.abs(x(b.at) - px) ? p : b));
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHot(near(((e.clientX - r.left) / r.width) * w));
  };
  // as many date labels as fit without touching: about one per 160 px, three at least on a phone
  const nx = Math.min(t.points.length, Math.max(3, Math.min(5, Math.floor((w - PAD.l - PAD.r) / 160))));
  const xt = Array.from({ length: nx }, (_, i) => t.from + (span * i) / Math.max(1, nx - 1));
  // heart rate
  const rates = t.points.flatMap((p) => [p.min, p.max, p.avg]).filter((v): v is number => v != null);
  const rLo = Math.min(50, ...rates) - 5, rHi = Math.max(110, ...rates) + 5;
  const yr = (v: number) => PAD.t + (1 - (v - rLo) / (rHi - rLo)) * (H - PAD.t - PAD.b);
  // extra beats a minute
  const ex = t.points.map((p) => p.extraPerMin).filter((v): v is number => v != null);
  const eHi = Math.max(2, ...ex) * 1.1;
  const ye = (v: number) => PAD.t + (1 - v / eHi) * (H - PAD.t - PAD.b);
  const axis = (ys: number[], y: (v: number) => number) => ys.map((v) => (
    <g key={v}><line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} className="wt-tr-grid" /><text x={PAD.l - 6} y={y(v) + 3.5} textAnchor="end" className="wt-tr-tick">{v}</text></g>
  ));
  const xAxis = xt.map((at, i) => <text key={i} x={x(at)} y={H - 6} textAnchor={i === 0 ? "start" : i === xt.length - 1 ? "end" : "middle"} className="wt-tr-tick">{when(at, years)}</text>);
  const cross = hot && <line x1={x(hot.at)} x2={x(hot.at)} y1={PAD.t} y2={H - PAD.b} className="wt-tr-cross" />;
  return (
    <div ref={ref} className="wt-tr" onPointerLeave={() => setHot(null)}>
      <figure>
        <figcaption>Heart rate on each strip <span>bpm: the dot is the average, the line its lowest to highest; the band is the usual resting 60 to 100</span></figcaption>
        <svg width={w} height={H} onPointerMove={onMove} role="img" aria-label={`Heart rate on ${t.points.length} strips; the table view lists every value`}>
          <rect x={PAD.l} width={w - PAD.l - PAD.r} y={yr(100)} height={yr(60) - yr(100)} className="wt-tr-band" />
          {axis(ticks(rLo, rHi, 3).filter((v) => v > rLo && v < rHi), yr)}
          {cross}
          {t.points.map((p) => p.avg != null && (
            <g key={p.id} data-hot={hot?.id === p.id || undefined}>
              {p.min != null && p.max != null && <line x1={x(p.at)} x2={x(p.at)} y1={yr(p.max)} y2={yr(p.min)} className="wt-tr-range" />}
              <circle cx={x(p.at)} cy={yr(p.avg)} r={4} className="wt-tr-dot" />
            </g>
          ))}
          {xAxis}
        </svg>
      </figure>
      {ex.length > 0 && (
        <figure>
          <figcaption>Extra beats a minute <span>from the upper and lower chambers together</span></figcaption>
          <svg width={w} height={H} onPointerMove={onMove} role="img" aria-label={`Extra beats a minute on ${ex.length} strips; the table view lists every value`}>
            {axis(ticks(0, eHi, 3).filter((v) => v < eHi), ye)}
            <line x1={PAD.l} x2={w - PAD.r} y1={ye(0)} y2={ye(0)} className="wt-tr-base" />
            {cross}
            {t.points.map((p) => p.extraPerMin != null && <circle key={p.id} cx={x(p.at)} cy={ye(p.extraPerMin)} r={4} className="wt-tr-dot" data-hot={hot?.id === p.id || undefined} />)}
            {xAxis}
          </svg>
        </figure>
      )}
      {hot && (
        <div className="wt-tr-tip" style={{ left: Math.min(w - 200, Math.max(0, x(hot.at) - 100)) }} role="status">
          <b>{hot.avg != null ? `${Math.round(hot.avg)} bpm` : "no rate"}</b>
          <span>{when(hot.at, true)}{hot.min != null && hot.max != null ? ` · ${Math.round(hot.min)} to ${Math.round(hot.max)}` : ""}</span>
          {hot.extraPerMin != null && <span>{hot.extraPerMin.toFixed(1)} extra beats a minute ({hot.s} upper, {hot.v} lower)</span>}
          <Link href={`/my-heart/watch/s/${encodeURIComponent(hot.id)}`} className="pen-link">Open this strip</Link>
        </div>
      )}
    </div>
  );
}

function Table({ t }: { t: T }) {
  return (
    <div className="tbl" tabIndex={0} role="region" aria-label="Every strip's numbers">
      <table>
        <thead><tr><th scope="col">Recorded</th><th scope="col">Average</th><th scope="col">Lowest to highest</th><th scope="col">Extra beats a minute</th><th scope="col"><span className="sr-only">Open</span></th></tr></thead>
        <tbody>
          {[...t.points].reverse().map((p) => (
            <tr key={p.id}>
              <th scope="row">{when(p.at, true)}</th>
              <td className="n">{p.avg != null ? `${Math.round(p.avg)} bpm` : "–"}</td>
              <td className="n">{p.min != null && p.max != null ? `${Math.round(p.min)} to ${Math.round(p.max)}` : "–"}</td>
              <td className="n">{p.extraPerMin != null ? `${p.extraPerMin.toFixed(1)} (${p.s} upper, ${p.v} lower)` : "not typed"}</td>
              <td><Link href={`/my-heart/watch/s/${encodeURIComponent(p.id)}`} className="pen-link">Open</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
