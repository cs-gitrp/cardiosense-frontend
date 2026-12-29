"use client";
/** Finding by finding, abroad: every finding scored at a hospital the models never trained on, its AUC there with its
 *  bootstrap 95% interval, beside the same finding at home (PTB-XL fold 10). Small multiples: one row per finding, one
 *  column per place, one shared scale, so identity is the column, never a colour. Numbers are printed only where the
 *  drop is clear (the whole interval sits below the home score); every number is in the table view and the tooltip. */
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import external from "@/lib/cardiosense/hood/data/external.json";
import { modelTestFor, nameFor } from "@/lib/cardiosense/findings/atlas";
import { findingFor } from "@/lib/cardiosense/findings";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { int } from "@/lib/cardiosense/hood/format";
import { facts } from "@/components/ui/facts";

type Cell = { auc: number; lo: number | null; hi: number | null; n: number };
type Site = { key: string; name: string; place: string };
const SITES_ORDER = ["georgia_us", "cpsc2018_china", "chapman_shaoxing_china", "ningbo_china", "sph_shandong_china"];
const LO = 0.5, HI = 1, W = 132, H = 30, PAD = 6;
const FEW = 30;
const x = (v: number) => PAD + ((Math.min(HI, Math.max(LO, v)) - LO) / (HI - LO)) * (W - 2 * PAD);
const f2 = (v: number) => v.toFixed(2);
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const range = (c: Cell) => (c.lo != null && c.hi != null ? `${f2(c.lo)} to ${f2(c.hi)}` : "no interval");

type Served = Record<string, { statements?: Record<string, { n_pos: number; auc: number; ci95: [number | null, number | null] }> }>;

export function useAbroad() {
  return useMemo(() => {
    const served = external.served as unknown as Served;
    const sites = SITES_ORDER.filter((k) => served[k]?.statements);
    const codes = Array.from(new Set(sites.flatMap((k) => Object.keys(served[k].statements!))));
    const rows = codes.map((code) => {
      const m = modelTestFor(code);
      const home: Cell | null = m ? { auc: m.auc, lo: m.aucCi95[0], hi: m.aucCi95[1], n: m.positives } : null;
      const abroad = Object.fromEntries(sites.map((k) => {
        const v = served[k].statements![code];
        return [k, v ? { auc: v.auc, lo: v.ci95[0], hi: v.ci95[1], n: v.n_pos } as Cell : null];
      })) as Record<string, Cell | null>;
      const drops = sites.map((k) => (home && abroad[k] ? home.auc - abroad[k]!.auc : -Infinity));
      const worst = Math.max(...drops), worstAt = sites[drops.indexOf(worst)];
      return { code, name: nameFor(code), home, abroad, worst: Number.isFinite(worst) ? worst : null, worstAt };
    });
    return { sites, rows };
  }, []);
}

/** How far a result must fall before it is labelled: more than this, with the whole interval below home. */
export const DROP = 0.05;
/** A clear drop: the whole interval abroad sits below the home score, and the score fell by more than DROP. */
export const clearDrop = (home: Cell | null, c: Cell | null) => !!home && !!c && c.hi != null && c.hi < home.auc && home.auc - c.auc > DROP;

export function AbroadGrid() {
  const t = useT();
  const { sites: keys, rows } = useAbroad();
  const sites: Site[] = keys.map((k) => ({ key: k, name: t(`hood.data.sites.${k}` as Key), place: t(`hood.data.places.${k}` as Key) }));
  const [order, setOrder] = useState<"drop" | "az">("drop");
  const [table, setTable] = useState(false);
  const [tip, setTip] = useState<{ x: number; y: number; head: string; value: string; rest: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const sorted = useMemo(() => [...rows].sort((a, b) => (order === "az" ? a.name.localeCompare(b.name) : (b.worst ?? -9) - (a.worst ?? -9))), [rows, order]);
  const drops = rows.flatMap((r) => keys.filter((k) => clearDrop(r.home, r.abroad[k])).map((k) => ({ r, k })));
  const cells = rows.reduce((n, r) => n + keys.filter((k) => r.abroad[k]).length, 0);
  const biggest = [...rows].filter((r) => r.worst != null).sort((a, b) => b.worst! - a.worst!)[0];

  const show = (e: React.PointerEvent, site: string, name: string, c: Cell, home: Cell | null) => {
    const r = box.current?.getBoundingClientRect(), cell = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (!r) return;
    setTip({
      x: cell.left - r.left + cell.width / 2, y: cell.top - r.top,
      head: `${name}, ${site}`, value: f2(c.auc),
      rest: `95% interval ${range(c)} · ${int(c.n)} ECGs had it${home ? ` · at home ${f2(home.auc)}` : ""}`,
    });
  };

  return (
    <section className="ev-sec" aria-labelledby="ab-h" id="abroad">
      <div className="ev-head">
        <h2 id="ab-h" className="display-m">Finding by finding, abroad</h2>
        <p className="lede">
          Each row is one finding; each column, one hospital the models never trained on, beside PTB-XL at home. The dot is
          how well it was read there, the line its 95% interval, and the dashed tick the same finding at home.
          {" "}{drops.length} of {cells} results fell by more than {DROP} with the whole interval below home, and carry their number{biggest ? <>; the largest drop is {lower(nameFor(biggest.code))} at {sites.find((s) => s.key === biggest.worstAt)?.name}, {f2(biggest.home!.auc)} at home and {f2(biggest.abroad[biggest.worstAt]!.auc)} there.</> : "."}
        </p>
      </div>

      <div className="ab-bar" role="group" aria-label="How to show it">
        <div className="gl-seg" role="radiogroup" aria-label="Order">
          <button type="button" role="radio" aria-checked={order === "drop"} onClick={() => setOrder("drop")}>Biggest drop first</button>
          <button type="button" role="radio" aria-checked={order === "az"} onClick={() => setOrder("az")}>A to Z</button>
        </div>
        <button type="button" className="pen-link" aria-pressed={table} onClick={() => setTable((v) => !v)}>{table ? "Show the chart" : "Show as a table"}</button>
        <p className="ab-key" aria-hidden={table}>
          <span><svg width="28" height="12"><line x1="2" x2="26" y1="6" y2="6" className="ab-ci" /><circle cx="14" cy="6" r="4" className="ab-dot" /></svg>AUC and its 95% interval</span>
          <span><svg width="14" height="14"><line x1="7" x2="7" y1="1" y2="13" className="ab-home" /></svg>At home</span>
          <span><svg width="14" height="12"><circle cx="7" cy="6" r="4" className="ab-dot" data-few /></svg>Fewer than {FEW} ECGs had it</span>
          <span><b className="ab-key-n">0.66</b>Fell by more than {DROP}</span>
        </p>
      </div>

      <div className="ab-wrap" ref={box} onPointerLeave={() => setTip(null)}>
        <div ref={facts} data-stack className="tbl ab-tbl" tabIndex={0} role="region" aria-label="Each finding at home and at each hospital abroad">
          <table>
            <thead>
              <tr>
                <th scope="col">Finding</th>
                <th scope="col" className="ab-col">At home<small>PTB-XL, Germany</small></th>
                {sites.map((s) => <th key={s.key} scope="col" className="ab-col">{s.name}<small>{s.place}</small></th>)}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.code}>
                  <th scope="row">{findingFor(r.code) ? <Link href={learnHref(r.code)}>{r.name}</Link> : r.name}</th>
                  <Plot c={r.home} home={null} label="at home" table={table} onShow={(e) => r.home && show(e, "at home", r.name, r.home, null)} isHome />
                  {sites.map((s) => {
                    const c = r.abroad[s.key];
                    return <Plot key={s.key} c={c} home={r.home} label={s.name} table={table} drop={clearDrop(r.home, c)} onShow={(e) => c && show(e, s.name, r.name, c, r.home)} />;
                  })}
                </tr>
              ))}
            </tbody>
            {!table && (
              <tfoot aria-hidden>
                <tr><td />{[null, ...sites].map((s, i) => (
                  <td key={i} className="ab-axis">
                    <svg viewBox={`0 0 ${W} 14`} width={W} height={14}>{[0.5, 0.75, 1].map((v) => <text key={v} x={x(v)} y={11} textAnchor={v === 0.5 ? "start" : v === 1 ? "end" : "middle"}>{v === 1 ? "1" : v}</text>)}</svg>
                  </td>
                ))}</tr>
              </tfoot>
            )}
          </table>
        </div>
        {tip && !table && (
          <div className="ab-tip" style={{ left: tip.x, top: tip.y }} role="presentation">
            <b>{tip.value}</b><span>{tip.head}</span><small>{tip.rest}</small>
          </div>
        )}
      </div>
      <p className="ev-foot">
        AUC: 1 is perfect, 0.5 is guessing. Only findings each hospital labels are scored there, so columns differ. An interval comes
        from 500 resamples of that hospital&rsquo;s ECGs; with few ECGs it is wide, and a dot without a line had too few to compute one.
      </p>
    </section>
  );
}

function Plot({ c, home, label, table, drop, onShow, isHome }: {
  c: Cell | null; home: Cell | null; label: string; table: boolean; drop?: boolean; isHome?: boolean;
  onShow: (e: React.PointerEvent) => void;
}) {
  if (!c) return <td className="ab-none"><span aria-hidden>–</span><span className="sr-only">not scored {label}</span></td>;
  const words = `${f2(c.auc)}, 95% interval ${range(c)}, ${int(c.n)} ECGs`;
  if (table) return <td className="n ab-num" data-drop={drop || undefined}><b>{f2(c.auc)}</b><small>{c.lo != null ? `${f2(c.lo)}–${f2(c.hi!)}` : "–"} · {int(c.n)}</small></td>;
  return (
    <td className="ab-cell" data-drop={drop || undefined} data-home={isHome || undefined} onPointerEnter={onShow} onPointerMove={onShow}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden>
        <line x1={PAD} x2={W - PAD} y1={H / 2} y2={H / 2} className="ab-grid" />
        {home && <line x1={x(home.auc)} x2={x(home.auc)} y1={3} y2={H - 3} className="ab-home" />}
        {c.lo != null && c.hi != null && <line x1={x(c.lo)} x2={x(c.hi)} y1={H / 2} y2={H / 2} className="ab-ci" />}
        <circle cx={x(c.auc)} cy={H / 2} r={4} className="ab-dot" data-few={c.n < FEW || undefined} />
        {drop && (x(c.auc) > 40
          ? <text x={x(c.auc) - 7} y={H / 2 - 6} textAnchor="end" className="ab-val">{f2(c.auc)}</text>
          : <text x={x(c.auc) + 7} y={H / 2 - 6} textAnchor="start" className="ab-val">{f2(c.auc)}</text>)}
      </svg>
      <span className="sr-only">{label}: {words}{drop ? ", clearly below home" : ""}</span>
    </td>
  );
}
