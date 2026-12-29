"use client";
/** All the strips together. First where the two readers of the same recording disagree, each strip drawn between its two
 *  answers. Then three charts on one time line (who said what, heart rate, extra beats) with a reader beside them:
 *  point at any mark, or step with the buttons, and that strip's own recording is on the paper. A table carries every
 *  number, and what the numbers can't say is always on the page with them. */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { formatDay, useKeepQuery } from "@/components/keep/useKeep";
import type { StripMeta } from "@/lib/watch/types";
import { labelSentence, lengthWords, readersSentence, ticks, trendsOf, type Said, type TrendPoint, type Trends as T } from "@/lib/watch/trends";
import { stripWhen } from "./parts";
import { Trace } from "./WatchTrace";
import { facts } from "@/components/ui/facts";

const H = 146, LANES = 118, PAD = { l: 40, r: 12, t: 12, b: 22 };
const FIRST = 3;   // disagreements shown before "Show all"
const when = (t: number, withYear: boolean) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
const hrefOf = (id: string) => `/my-heart/watch/s/${encodeURIComponent(id)}`;

const OURS: Record<string, string> = { af: "Atrial fibrillation likely", notAf: "Atrial fibrillation unlikely", none: "No answer about atrial fibrillation" };
const ours = (s: Said) => OURS[s ?? "none"];
const watchWords = (p: Pick<TrendPoint, "label">) => (p.label ? `“${p.label}”` : "No label");
const beats = (n: number) => (n === 0 ? "No extra beats" : n === 1 ? "1 extra beat" : `${n} extra beats`);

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
  const byId = useMemo(() => new Map(strips.map((m) => [m.id, m])), [strips]);
  const [table, setTable] = useState(false);
  if (!t) return null;
  const drawn = t.dated.length > 1;
  const from = t.from != null ? when(t.from, true) : "", to = t.to != null ? when(t.to, true) : "";
  return (
    <section className="wa" aria-labelledby="wa-h">
      <div className="wa-head">
        <h2 id="wa-h" className="display-m">All the strips together</h2>
        <div>
          <p className="wa-lede">
            <b>{lengthWords(t.seconds)}</b> of heartbeat, on {t.points.length} strips{!from ? "" : from === to ? ` from ${from}` : ` between ${from} and ${to}`}. The time in between isn&rsquo;t here.
          </p>
          <p>{labelSentence(t)} {readersSentence(t)}</p>
          {(t.noisy > 0 || t.undated > 0) && (
            <p className="wa-fine">
              {t.noisy > 0 && `${t.noisy === 1 ? "1 strip was" : `${t.noisy} strips were`} mostly noise, which is about the recording, not the heart. `}
              {t.undated > 0 && `${t.undated === 1 ? "1 strip has no date, so it is" : `${t.undated} strips have no date, so they are`} counted here but not on the time line.`}
            </p>
          )}
        </div>
      </div>
      {t.differ.length > 0 && <Disagreements list={t.differ} byId={byId} />}
      <div className="wa-over">
        <div className="wa-bar">
          <h3 className="title-sub">Strip by strip</h3>
          {drawn && <button type="button" className="pen-link" aria-pressed={table} onClick={() => setTable((v) => !v)}>{table ? "Show the charts" : "Show as a table"}</button>}
        </div>
        {table || !drawn ? <Table t={t} byId={byId} /> : <Charts t={t} byId={byId} />}
      </div>
      <div className="wa-limits" role="note" aria-label="What these can’t say">
        <p><b>Not a sample of the heart.</b> People record when they feel something, when the watch asks, and when they remember. The quiet times are missing, so nothing here is a rate per day.</p>
        <p><b>About 30 seconds each.</b> One strip is one lead from the wrist or fingers. A normal strip doesn&rsquo;t mean a normal day, and the gaps between strips hold no information at all.</p>
        <p><b>Neither reader is a diagnosis.</b> Both read the same short recording, and a doctor looking at it may say something different from either.</p>
      </div>
    </section>
  );
}

/** The first ten seconds of a saved strip on ECG paper. The last one stays until the next is read, so nothing blinks. */
function Paper({ id }: { id: string }) {
  const q = useKeepQuery((s) => s.strip(id), [id]);
  const d = q.state === "ready" ? q.data?.strip.display : null;
  if (q.state !== "loading" && !d?.signal?.length) return <p className="wa-paper wa-fine">This strip&rsquo;s recording can&rsquo;t be drawn. Its numbers are still in the diary.</p>;
  return (
    <div className="wa-paper">
      <div className="wa-sheet">{d && <Trace values={d.signal} fs={d.fs} seconds={10} label="The first ten seconds of this strip" />}</div>
    </div>
  );
}

function Disagreements({ list, byId }: { list: TrendPoint[]; byId: Map<string, StripMeta> }) {
  const [all, setAll] = useState(false);
  return (
    <section className="wa-differ" aria-labelledby="wa-differ-h">
      <div>
        <h3 id="wa-differ-h" className="title-sub">{list.length === 1 ? "Where they disagree" : `The ${list.length} where they disagree`}</h3>
        <p>Same recording, two answers. Neither settles it, so these are the strips to show a doctor. If someone feels unwell now, don&rsquo;t wait for either: call 112.</p>
      </div>
      <ol>
        {(all ? list : list.slice(0, FIRST)).map((p) => {
          const m = byId.get(p.id)!, date = m.recorded && p.at != null ? stripWhen(m) : "No date";
          return (
            <li key={p.id} data-testid="disagreement">
              <p className="wa-said"><small>The watch said</small><b>{watchWords(p)}</b></p>
              <Paper id={p.id} />
              <p className="wa-said" data-ours><small>CardioSense said</small><b>{ours(p.ours)}</b></p>
              {m.noise === "mostly noisy" && <p className="wa-fine">This strip was mostly noise, so neither answer has much to go on.</p>}
              <Link href={hrefOf(p.id)} className="pen-link">{date}: open this strip</Link>
            </li>
          );
        })}
      </ol>
      {list.length > FIRST && <button type="button" className="pen-link" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? `Show the latest ${FIRST}` : `Show all ${list.length}`}</button>}
    </section>
  );
}

/** One reader's answer: a full dot for atrial fibrillation, an open one for not, a short dash for no answer. */
function Answer({ x, y, said }: { x: number; y: number; said: Said }) {
  return said ? <circle cx={x} cy={y} r={5} className="wa-ans" data-said={said} /> : <line x1={x - 4} x2={x + 4} y1={y} y2={y} className="wa-none" />;
}

function Charts({ t, byId }: { t: T; byId: Map<string, StripMeta> }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const router = useRouter();
  const pts = t.dated;
  const [picked, setPicked] = useState<string | null>(null);
  const at = Math.max(0, picked == null ? pts.length - 1 : pts.findIndex((p) => p.id === picked));
  const hot = pts[at], meta = byId.get(hot.id)!;
  const from = t.from!, span = Math.max(1, t.to! - from), pad = span * 0.04, wide = w - PAD.l - PAD.r;
  const years = new Date(from).getFullYear() !== new Date(t.to!).getFullYear();
  const x = (v: number) => PAD.l + ((v - from + pad) / (span + 2 * pad)) * wide;
  const near = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / (r.width || 1)) * w;
    return pts.reduce((b, p) => (Math.abs(x(p.at) - px) < Math.abs(x(b.at) - px) ? p : b));
  };
  // a mouse points and then clicks to open; a finger only points, and opens with the link in the reader
  const touch = useRef(false);
  const on = {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => { touch.current = e.pointerType !== "mouse"; setPicked(near(e).id); },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => setPicked(near(e).id),
    onClick: (e: React.MouseEvent<SVGSVGElement>) => { if (!touch.current) router.push(hrefOf(near(e).id)); },
  };
  // as many date labels as fit without touching: about one per 160 px, three at least on a phone
  const nx = Math.min(pts.length, Math.max(3, Math.min(5, Math.floor(wide / 160))));
  const xt = Array.from({ length: nx }, (_, i) => from + (span * i) / Math.max(1, nx - 1));
  const names = xt.map((v) => when(v, years));
  const xAxis = (h: number) => xt.map((v, i) => names[i] !== names[i - 1] && <text key={i} x={x(v)} y={h - 6} textAnchor={i === 0 ? "start" : i === xt.length - 1 ? "end" : "middle"} className="wt-tr-tick">{names[i]}</text>);
  const rates = pts.flatMap((p) => [p.min, p.max, p.avg]).filter((v): v is number => v != null);
  const rLo = Math.min(50, ...rates) - 5, rHi = Math.max(110, ...rates) + 5;
  const yr = (v: number) => PAD.t + (1 - (v - rLo) / (rHi - rLo)) * (H - PAD.t - PAD.b);
  const typed = pts.filter((p) => p.extra != null);
  const eHi = Math.max(3, ...typed.map((p) => p.extra!)) * 1.1;
  const ye = (v: number) => PAD.t + (1 - v / eHi) * (H - PAD.t - PAD.b);
  const axis = (ys: number[], y: (v: number) => number) => ys.map((v) => (
    <g key={v}><line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} className="wt-tr-grid" /><text x={PAD.l - 6} y={y(v) + 3.5} textAnchor="end" className="wt-tr-tick">{v}</text></g>
  ));
  const cross = (h: number) => <line x1={x(hot.at)} x2={x(hot.at)} y1={0} y2={h - PAD.b} className="wt-tr-cross" />;
  const Y1 = 26, Y2 = 66;
  // where they differ is drawn last, so nothing hides it
  const lanes = pts.slice().sort((a, b) => Number(a.differ) - Number(b.differ));
  const step = (d: number) => setPicked(pts[Math.min(pts.length - 1, Math.max(0, at + d))].id);
  return (
    <div className="wa-grid">
      <div ref={ref} className="wt-tr">
        <figure>
          <figcaption>Is it atrial fibrillation?
            <span className="wa-key">
              <i><svg width="12" height="12" aria-hidden><circle cx="6" cy="6" r="4.5" className="wa-ans" data-said="af" /></svg>yes</i>
              <i><svg width="12" height="12" aria-hidden><circle cx="6" cy="6" r="4.5" className="wa-ans" data-said="notAf" /></svg>no</i>
              <i><svg width="12" height="12" aria-hidden><line x1="2" x2="10" y1="6" y2="6" className="wa-none" /></svg>no answer</i>
              {t.differ.length > 0 && <i><svg width="12" height="12" aria-hidden><line x1="6" x2="6" y1="0" y2="12" className="wa-tie" data-differ /></svg>they disagree</i>}
            </span>
          </figcaption>
          <svg width={w} height={LANES} {...on} role="img" aria-label={`What the watch and CardioSense each said about atrial fibrillation on ${pts.length} strips. ${readersSentence(t)} The table lists every answer.`}>
            {cross(LANES)}
            {([[Y1, "The watch", -11], [Y2, "CardioSense", 20]] as const).map(([y, name, dy]) => (
              <g key={name}><line x1={PAD.l} x2={w - PAD.r} y1={y} y2={y} className="wt-tr-grid" /><text x={0} y={y + dy} className="wt-tr-tick">{name}</text></g>
            ))}
            {lanes.map((p) => (
              <g key={p.id} data-hot={hot.id === p.id || undefined}>
                {p.watch && p.ours && <line x1={x(p.at)} x2={x(p.at)} y1={Y1 + 5} y2={Y2 - 5} className="wa-tie" data-differ={p.differ || undefined} />}
                <Answer x={x(p.at)} y={Y1} said={p.watch} /><Answer x={x(p.at)} y={Y2} said={p.ours} />
              </g>
            ))}
            {xAxis(LANES)}
          </svg>
        </figure>
        <figure>
          <figcaption>Heart rate <span>bpm: the dot is a strip&rsquo;s average, the line its lowest to highest; the band is the usual resting 60 to 100{t.rate && t.points.length > 2 ? `. The median across strips is ${Math.round(t.rate.median)}` : ""}</span></figcaption>
          <svg width={w} height={H} {...on} role="img" aria-label={`Heart rate on ${pts.length} strips; the table lists every value`}>
            <rect x={PAD.l} width={wide} y={yr(100)} height={yr(60) - yr(100)} className="wt-tr-band" />
            {axis(ticks(rLo, rHi, 3).filter((v) => v > rLo && v < rHi), yr)}
            {cross(H)}
            {pts.map((p) => p.avg != null && (
              <g key={p.id} data-hot={hot.id === p.id || undefined}>
                {p.min != null && p.max != null && <line x1={x(p.at)} x2={x(p.at)} y1={yr(p.max)} y2={yr(p.min)} className="wt-tr-range" />}
                <circle cx={x(p.at)} cy={yr(p.avg)} r={4} className="wt-tr-dot" />
              </g>
            ))}
            {xAxis(H)}
          </svg>
        </figure>
        {typed.length > 0 && (
          <figure>
            <figcaption>Extra beats <span>how many were on each strip, from the upper and lower chambers together</span></figcaption>
            <svg width={w} height={H} {...on} role="img" aria-label={`Extra beats on ${typed.length} strips; the table lists every value`}>
              {axis(ticks(0, eHi, 3).filter((v) => v < eHi && Number.isInteger(v)), ye)}
              <line x1={PAD.l} x2={w - PAD.r} y1={ye(0)} y2={ye(0)} className="wt-tr-base" />
              {cross(H)}
              {typed.map((p) => <circle key={p.id} cx={x(p.at)} cy={ye(p.extra!)} r={4} className="wt-tr-dot" data-hot={hot.id === p.id || undefined} />)}
              {xAxis(H)}
            </svg>
          </figure>
        )}
      </div>
      <div className="wa-reader" role="group" aria-label="The strip pointed at">
        <div className="wa-turn">
          <button type="button" onClick={() => step(-1)} disabled={at === 0} aria-label="Earlier strip"><ArrowLeft size={18} aria-hidden /></button>
          <span>{at + 1} of {pts.length}</span>
          <button type="button" onClick={() => step(1)} disabled={at === pts.length - 1} aria-label="Later strip"><ArrowRight size={18} aria-hidden /></button>
        </div>
        <p className="title-item" aria-live="polite">{stripWhen(meta)}</p>
        <Paper id={hot.id} />
        <dl>
          <div><dt>The watch</dt><dd>{watchWords(hot)}</dd></div>
          <div><dt>CardioSense</dt><dd>{ours(hot.ours)}</dd></div>
          <div><dt>Heart rate</dt><dd>{hot.avg == null ? "Not measured" : `${Math.round(hot.avg)} bpm${hot.min != null && hot.max != null ? `, ${Math.round(hot.min)} to ${Math.round(hot.max)}` : ""}`}</dd></div>
          <div><dt>Extra beats</dt><dd>{hot.extra == null ? "Not sorted by type" : hot.extra === 0 ? "None found" : `${beats(hot.extra)}: ${hot.s} upper, ${hot.v} lower`}</dd></div>
        </dl>
        <Link href={hrefOf(hot.id)} className="pen-link">Open this strip</Link>
      </div>
    </div>
  );
}

function Table({ t, byId }: { t: T; byId: Map<string, StripMeta> }) {
  const newest = [...t.dated].reverse(), rest = t.points.filter((p) => p.at == null);
  return (
    <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label="Every strip’s numbers">
      <table>
        <thead><tr><th scope="col">Recorded</th><th scope="col">The watch said</th><th scope="col">CardioSense said</th><th scope="col">Average</th><th scope="col">Lowest to highest</th><th scope="col">Extra beats</th><th scope="col"><span className="sr-only">Open</span></th></tr></thead>
        <tbody>
          {[...newest, ...rest].map((p) => {
            const date = p.at == null ? `No date, saved ${formatDay(byId.get(p.id)!.savedAt)}` : stripWhen(byId.get(p.id)!);
            return (
              <tr key={p.id} data-differ={p.differ || undefined}>
                <th scope="row">{date}</th>
                <td>{watchWords(p)}</td>
                <td>{ours(p.ours)}{p.differ && <b className="wa-mark"> They disagree</b>}</td>
                <td className="n">{p.avg != null ? `${Math.round(p.avg)} bpm` : "–"}</td>
                <td className="n">{p.min != null && p.max != null ? `${Math.round(p.min)} to ${Math.round(p.max)}` : "–"}</td>
                <td className="n">{p.extra == null ? "not typed" : p.extra ? `${p.extra} (${p.s} upper, ${p.v} lower)` : "0"}</td>
                <td><Link href={hrefOf(p.id)} className="pen-link" aria-label={`Open the strip: ${date}`}>Open</Link></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
