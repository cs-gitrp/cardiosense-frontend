"use client";
/** "Next to a normal ECG" on the evidence page: every check written before the data, passed or failed, and why the page
 *  shows the two beats without marks (GET /v1/twin/model). Left out when the server has no twin library. */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";
import { int } from "@/lib/cardiosense/hood/format";
import { Whisker } from "./Whisker";
import { facts } from "@/components/ui/facts";

type Check = { k: number; n: number; share: number; ci95: [number, number]; needs?: number; needs_at_most?: number; passes: boolean };
type Card = { library?: { n: number }; preregistration?: string; validation?: { people: number; [k: string]: unknown } };

/** The checks in reading order, with what each asked, in plain words. */
const ROWS: [string, string][] = [
  ["V1_available", "A twin is found for a full 12-lead reading"],
  ["V3_rate_and_axis", "The twin’s heart rate and axis are close to yours"],
  ["V2_twin_reads_normal", "Our own model also reads the twin as normal"],
  ["V5_false_highlights", "Normal ECGs get no mark (a mark here is a false alarm)"],
  ["V4_segment.BBB", "Marks point at the right part: bundle branch block"],
  ["V4_segment.1AVB", "Marks point at the right part: long PR interval"],
  ["V4_segment.LVH", "Marks point at the right part: thick heart muscle"],
  ["V4_segment.STTC", "Marks point at the right part: ST and T changes"],
];

const pick = (v: Record<string, unknown>, path: string) => path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], v) as Check | undefined;

export function TwinChecks() {
  const [c, setC] = useState<Card | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${API_URL}/v1/twin/model`, { signal: ctrl.signal }).then((r) => (r.ok ? r.json() : null)).then((d: Card | null) => setC(d?.validation ? d : null)).catch(() => {});
    return () => ctrl.abort();
  }, []);
  const v = c?.validation;
  if (!v) return null;
  const rows = ROWS.map(([key, said]) => ({ key, said, r: pick(v, key) })).filter((x) => x.r);
  const passed = rows.filter((x) => x.r!.passes).length;
  const doubted = pick(v, "V2_twin_reads_normal");
  return (
    <section className="ev-sec" aria-labelledby="tw-h" id="normal-twin">
      <div className="ev-head">
        <h2 id="tw-h" className="display-m">Next to a normal ECG, and no mark we can&rsquo;t prove</h2>
        <p className="lede">
          Each reading can sit beside another person&rsquo;s normal ECG, one of {c?.library ? int(c.library.n) : "thousands of"} that
          cardiologists called normal. The rules were written before the test, on {int(v.people)} people it had never seen.
          {" "}{passed} of {rows.length} checks met their bar, and the page keeps to what it can stand behind.
        </p>
      </div>
      <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label="Checks for the normal ECG comparison">
        <table style={{ minWidth: 640 }}>
          <thead><tr><th scope="col">What was checked</th><th scope="col">Result</th><th scope="col">Needed</th><th scope="col"><span className="sr-only">Passed</span></th></tr></thead>
          <tbody>
            {rows.map(({ key, said, r }) => (
              <tr key={key}>
                <th scope="row">{said}</th>
                <td className="n"><span className="ev-cell"><b>{Math.round(r!.share * 100)} in 100</b><Whisker v={r!.share} lo={r!.ci95[0]} hi={r!.ci95[1]} min={0} max={1} mark={r!.needs ?? r!.needs_at_most} /></span><small>{r!.k} of {r!.n}</small></td>
                <td className="n">{r!.needs_at_most != null ? `at most ${Math.round(r!.needs_at_most * 1000) / 10}` : `${Math.round((r!.needs ?? 0) * 100)}`} in 100</td>
                <td data-few={!r!.passes || undefined}><small>{r!.passes ? "passed" : "failed"}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ev-abroad ev-tw">
        <p className="cal">
          So the page shows the two beats side by side and marks nothing. When marks appeared they were seldom wrong, but they
          missed most of what was there, and a missing mark reads as &ldquo;nothing here&rdquo;.
        </p>
        {doubted && (
          <p className="ev-aside">
            About {Math.round((1 - doubted.share) * 10)} in 10 of the normal ECGs it picks are ones our own model is less sure are
            normal. The page says so whenever that happens.
          </p>
        )}
      </div>
    </section>
  );
}
