"use client";
/** "Extra beats on one lead" on the evidence page: how the watch strips' beat classifier did on recordings it never saw
 *  (GET /v1/watch/model: MIT-BIH DS2, the standard inter-patient split, and INCART, a different database). Every number
 *  is read from the card, the weak ones first in the words. Left out when the server has no beat classifier. */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";
import { int } from "@/lib/cardiosense/hood/format";
import { Whisker } from "./Whisker";
import { facts } from "@/components/ui/facts";

type Cls = { se: number; ppv: number | null; tp: number; true: number; called: number; se_ci95: [number, number]; ppv_ci95?: [number, number] };
type Test = { beats: number; records: number; classes: Record<"N" | "S" | "V", Cls>; missed_by_detector: Record<string, number> | null };
type Card = { beats?: { name: string; version: string; test: Record<string, Test>; limitations: string[]; train?: { data: string } } };

/** The tests in reading order, in plain words. */
const ROWS: [string, string][] = [
  ["mitbih_ds2_mlii", "MIT-BIH, lead MLII, beats placed by experts"],
  ["mitbih_ds2_mlii_our_detector", "MIT-BIH, lead MLII, beats found by our own detector"],
  ["mitbih_ds2_second_lead", "MIT-BIH, the recording’s second lead"],
  ["incart_lead_I", "INCART, lead I (the lead a watch records)"],
  ["incart_lead_I_our_detector", "INCART, lead I, beats found by our own detector"],
  ["incart_lead_II", "INCART, lead II"],
];
const CLASSES: ["N" | "S" | "V", string][] = [
  ["N", "Ordinary beats"],
  ["S", "Extra beats from the upper chambers"],
  ["V", "Extra beats from the lower chambers"],
];
const per100 = (p: number) => Math.round(p * 100);

export function BeatChecks() {
  const [c, setC] = useState<Card | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${API_URL}/v1/watch/model`, { signal: ctrl.signal }).then((r) => (r.ok ? r.json() : null)).then((d: Card | null) => setC(d?.beats?.test ? d : null)).catch(() => {});
    return () => ctrl.abort();
  }, []);
  const b = c?.beats;
  if (!b) return null;
  const rows = ROWS.map(([key, said]) => ({ key, said, t: b.test[key] })).filter((x) => x.t);
  const watch = b.test.incart_lead_I, mit = b.test.mitbih_ds2_mlii;
  return (
    <section className="ev-sec" aria-labelledby="bt-h" id="extra-beats">
      <div className="ev-head">
        <h2 id="bt-h" className="display-m">Extra beats on one lead</h2>
        <p className="lede">
          Watch strips are read beat by beat: each beat is called ordinary, an extra beat from the upper chambers, or one from the
          lower chambers. It was tested on recordings it never saw, from two databases.
          {watch && <> On lead I, the lead a watch records, it found {per100(watch.classes.V.se)} in 100 extra beats from the lower
          chambers but only {per100(watch.classes.S.se)} in 100 from the upper chambers.</>}
        </p>
      </div>
      <div ref={facts} data-stack className="tbl ev-bt" tabIndex={0} role="region" aria-label="How the beat classifier did on each test">
        <table style={{ minWidth: 900 }}>
          <thead>
            <tr><th scope="col">Test</th>{CLASSES.map(([k, name]) => <th key={k} scope="col">{name}: found</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(({ key, said, t }) => {
              const missed = t!.missed_by_detector ? Object.values(t!.missed_by_detector).reduce((s, v) => s + v, 0) : 0;
              return (
                <tr key={key}>
                  <th scope="row">{said}<small>{int(t!.beats)} beats, {t!.records} recordings{missed ? `; the detector missed ${int(missed)} beats` : ""}</small></th>
                  {CLASSES.map(([k]) => {
                    const x = t!.classes[k];
                    return (
                      <td key={k} className="n" data-few={x.se < 0.5 || undefined}>
                        <span className="ev-cell"><b>{per100(x.se)} in 100</b><Whisker v={x.se} lo={x.se_ci95[0]} hi={x.se_ci95[1]} min={0} max={1} /></span>
                        <small>{int(x.tp)} of {int(x.true)}</small>
                        {x.ppv != null && <small>right {per100(x.ppv)} in 100 when called</small>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="ev-abroad ev-tw">
        {mit && (
          <p className="cal">
            Extra beats from the upper chambers are the hard ones: on MIT-BIH it found {per100(mit.classes.S.se)} in 100. With one lead
            there is no P wave to compare across leads, so it judges them mostly by how early they come, and misses those that come
            barely early. A strip that says &ldquo;no extra beats&rdquo; can still have them.
          </p>
        )}
        <ul className="ev-aside ev-limits">{b.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
      </div>
    </section>
  );
}
