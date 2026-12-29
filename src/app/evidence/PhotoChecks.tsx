"use client";
/** Photo reading on the evidence page (GET /v1/image/model): how close the digitiser's recovered signal comes to the one
 *  the machine recorded, as SNR medians with their quartiles (the spread is the honest part), the end-to-end run by kind
 *  of picture (four records each: enough to rank kinds, not to put an interval on one), and when it refuses. */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";
import { int } from "@/lib/cardiosense/hood/format";
import { Whisker } from "./Whisker";
import { facts } from "@/components/ui/facts";

type Snr = { median: number; q25: number; q75: number };
type Src = { name?: string; n: number; nothing_recovered: number; failure_rate: number; snr_db: Snr };
export type ImageCard = {
  what: string; measure: string; item: string; run_on: string;
  digitiser: { name: string; repo: string; licence: string };
  by_source: Record<string, { what: string; variants: Record<string, Src> }>;
  end_to_end: { what: string; by_kind: Record<string, { n: number; median_snr_db: number; median_seconds: number; statuses: Record<string, number> }>; refused_for_an_unknown_layout?: number; caveat: string };
  /** the rules in words, and (since 25 Dec 2026) what happened with ordinary photographs */
  refuses: Record<string, unknown> & { provisional?: string; measured_on_ordinary_photos?: Ordinary };
  limits: string[];
};
type Ordinary = { measured?: boolean; n?: number; refused?: number; wrongly_accepted?: number; run_on?: string; not_claimed?: string };
type State = { k: "loading" } | { k: "ok"; c: ImageCard } | { k: "missing" };

const DB: [number, number] = [-5, 25];
export const dateOf = (iso: string) => { const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); };
const db = (v: number) => `${v.toFixed(1).replace("-", "−")} dB`;
const REFUSE: Record<string, string> = {
  not_an_ecg_printout: "Not an ECG printout", layout_not_recognised: "Layout not recognised", unreadable: "Too little could be read", too_large: "Picture too large",
};

export function PhotoChecks() {
  const [s, setS] = useState<State>({ k: "loading" });
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${API_URL}/v1/image/model`, { signal: ctrl.signal })
      .then(async (r) => setS(r.ok ? { k: "ok", c: await r.json() } : { k: "missing" }))
      .catch((e) => { if (e?.name !== "AbortError") setS({ k: "missing" }); });
    return () => ctrl.abort();
  }, []);
  if (s.k === "loading") return null;
  if (s.k === "missing") return (
    <section className="ev-sec" aria-labelledby="ph-h" id="photos">
      <div className="ev-head"><h2 id="ph-h" className="display-m">Reading a photo of an ECG</h2>
        <p className="lede">The photo-reading results are not loaded on this server, so they can&rsquo;t be shown here.</p></div>
    </section>
  );
  const c = s.c, kinds = Object.entries(c.end_to_end.by_kind).sort((x, y) => y[1].median_snr_db - x[1].median_snr_db);
  const sources = Object.entries(c.by_source).filter(([, v]) => v?.variants);
  // the same kind of picture at two sources: the pair shows how little these numbers carry over
  const phone = sources.map(([k, v]) => [k, Object.values(v.variants).find((x) => x.name === "phone photo")] as const).filter(([, x]) => x);
  const { provisional, measured_on_ordinary_photos: o, ...rest } = c.refuses;
  const rules = Object.entries(rest).filter((r): r is [string, string] => typeof r[1] === "string");   // a newer server may send more than words
  return (
    <section className="ev-sec" aria-labelledby="ph-h" id="photos">
      <div className="ev-head">
        <h2 id="ph-h" className="display-m">Reading a photo of an ECG</h2>
        <p className="lede">
          A photo is turned back into a signal before it is read. How close that signal comes to the one the machine recorded is
          measured in dB: higher is closer, and 0 dB is what drawing nothing at all would score. At 20 dB the error is about a
          tenth the size of the signal.
        </p>
      </div>
      <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label="By kind of picture">
        <table style={{ minWidth: 700 }}>
          <thead><tr><th scope="col">Kind of picture</th><th scope="col">Typical closeness</th><th scope="col">Time to read</th><th scope="col">What happened</th></tr></thead>
          <tbody>
            {kinds.map(([k, v]) => (
              <tr key={k}>
                <th scope="row">{k[0].toUpperCase() + k.slice(1)}<small>{v.n} records</small></th>
                <td className="n" data-few={v.median_snr_db < 3 || undefined}><b>{db(v.median_snr_db)}</b></td>
                <td className="n">{Math.round(v.median_seconds)} s</td>
                <td><small>{Object.entries(v.statuses).map(([st, n]) => `${n} ${st === "caution" ? "read with caution" : st}`).join(", ")}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ev-aside ev-ph-note">
        {kinds.length > 0 && <>{kinds[kinds.length - 1][0][0].toUpperCase() + kinds[kinds.length - 1][0].slice(1)} was the hardest kind of picture: a typical one scored {db(kinds[kinds.length - 1][1].median_snr_db)}. </>}
        {c.end_to_end.caveat} Times are on a 4-core cloud computer.
      </p>

      <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label="By picture set">
        <table style={{ minWidth: 700 }}>
          <thead><tr><th scope="col">Picture set (ECG-Image-Database)</th><th scope="col">Middle half of results</th><th scope="col">Nothing recovered</th></tr></thead>
          {sources.map(([k, src]) => {
            // "another capture" follows code order (02 before 15); rows then sort by score, closest first
            const seen = new Map<string, number>(), all = src.variants.all;
            const rows = Object.entries(src.variants).filter(([code]) => code !== "all").sort(([x], [y]) => x.localeCompare(y))
              .map(([code, v]) => { const name = v.name ?? code, again = seen.get(name) ?? 0; seen.set(name, again + 1); return { code, v, label: `${name[0].toUpperCase()}${name.slice(1)}${again ? ", another capture" : ""}` }; })
              .sort((x, y) => y.v.snr_db.median - x.v.snr_db.median);
            return (
              <tbody key={k}>
                <tr className="ev-ph-group"><th scope="rowgroup" colSpan={3}>Set {k}<small>{src.what}</small></th></tr>
                {rows.map((r) => <SrcRow key={r.code} name={r.label} v={r.v} unit={k === "D2" ? "ECGs" : "pictures"} />)}
                {all && <SrcRow name="All together" v={all} unit={k === "D2" ? "ECGs (two pages each)" : "pictures"} total />}
              </tbody>
            );
          })}
        </table>
      </div>

      {phone.length >= 2 && (
        <p className="ev-aside ev-ph-note">
          The same kind of picture does not score the same everywhere: a phone photo scored {phone.map(([k, x], i) => <span key={k}>{i ? (i === phone.length - 1 ? " but " : ", ") : ""}{db(x!.snr_db.median)} in set {k}</span>)}, with
          another hospital&rsquo;s printouts and another phone. Take these numbers as a guide to which pictures are harder, not as what your picture will get.
        </p>
      )}

      <div className="ev-abroad ev-tw">
        <div className="cal">
          <p>It refuses a picture rather than guess when:</p>
          <ul className="ev-limits">{rules.map(([k, v]) => <li key={k}><b>{REFUSE[k] ?? k.replace(/_/g, " ")}</b>: {v}</li>)}</ul>
          {typeof provisional === "string" && <p className="ev-ph-prov">{provisional}</p>}
          {o?.measured && o.n != null && o.refused != null && (
            <p className="ev-ph-prov">
              <b>Shown {int(o.n)} ordinary photographs, it refused {o.refused === o.n ? "every one" : `${int(o.refused)} and wrongly read ${int(o.n - o.refused)}`}</b>{o.run_on ? `, on ${dateOf(o.run_on)}` : ""}.{o.not_claimed ? ` ${o.not_claimed}` : ""}
            </p>
          )}
        </div>
        <div className="ev-aside">
          <ul className="ev-limits">{c.limits.map((l) => <li key={l}>{l}</li>)}</ul>
          <p>Measured on {dateOf(c.run_on)} with <a className="pen-link" href={c.digitiser.repo} target="_blank" rel="noreferrer">{c.digitiser.name}</a> ({c.digitiser.licence}). {c.measure}.</p>
        </div>
      </div>
    </section>
  );
}

function SrcRow({ name, v, unit, total }: { name: string; v: Src; unit: string; total?: boolean }) {
  return (
    <tr data-total={total || undefined}>
      <th scope="row">{name}<small>{int(v.n)} {unit}</small></th>
      <td className="n">
        <span className="ev-cell"><b>{db(v.snr_db.median)}</b><Whisker v={v.snr_db.median} lo={v.snr_db.q25} hi={v.snr_db.q75} min={DB[0]} max={DB[1]} /></span>
        <small>a quarter below {db(v.snr_db.q25)}, a quarter above {db(v.snr_db.q75)}</small>
      </td>
      <td className="n" data-few={v.nothing_recovered > 0 || undefined}><small>{v.nothing_recovered} of {int(v.n)}</small></td>
    </tr>
  );
}
