"use client";
/**
 * "What would normal look like": the person's median beat next to a real normal ECG of somebody else (feature 13).
 *
 * Plain on purpose: it works in every state and uses only the site's tokens; the design session gives it its look.
 * Must not be lost in a redesign: the sentence that this is another person (`twin.note`), the reasons when there is no
 * twin, "no P wave to compare", the marks being larger than normal variation, how often marks miss (`twin.limits`), the
 * attribution (CC BY 4.0), and the still side by side for reduced motion.
 */
import { useId, useState } from "react";
import { useReducedMotion } from "@/components/see/hooks";
import { useLens } from "@/lib/prefs/useLens";
import type { Lens } from "@/lib/prefs/prefs";
import "./twin.css";
import { BeatMorph } from "./BeatMorph";
import type { Twin, TwinDifference, TwinSegment } from "./types";
import {
  INTERVAL, INTRO, NOT_HERE, NOT_SAVED, personText, relaxedText, TITLE, UNAVAILABLE_TITLE,
} from "./words";
import { facts } from "@/components/ui/facts";

export interface NormalTwinProps {
  /** The reading's `twin` field (use `twinOf(analysis)`): undefined = the saved reading has none, null = this server
   * has none. */
  twin: Twin | null | undefined;
  /** The reading is still on its way. */
  loading?: boolean;
  /** Defaults to the person's lens. */
  lens?: Lens;
  /** Defaults to the device's setting. */
  reducedMotion?: boolean;
  className?: string;
}

export function NormalTwin({ twin, loading = false, lens, reducedMotion, className = "" }: NormalTwinProps) {
  const id = useId();
  const prefLens = useLens();
  const device = useReducedMotion();
  const l = lens ?? prefLens;
  return (
    <section aria-labelledby={`${id}-h`} className={`nt ${className}`}
      data-state={loading ? "loading" : twin === undefined ? "not_saved" : twin?.status ?? "not_here"}>
      <h2 id={`${id}-h`} className="display-m">{TITLE}</h2>
      {loading ? (
        <div role="status" className="nt-fine">
          Looking for the nearest normal ECG...
        </div>
      ) : !twin ? (
        <p className="nt-fine">{twin === undefined ? NOT_SAVED : NOT_HERE}</p>
      ) : twin.status === "unavailable" || !twin.beat ? (
        <div className="cal">
          <p className="title-item">{UNAVAILABLE_TITLE[twin.reason?.code ?? ""] ?? "Not compared"}</p>
          {twin.reason && <p className="nt-fine">{twin.reason.text}</p>}
        </div>
      ) : (
        <Comparison key={twin.twin?.ecg_id} twin={twin} beat={twin.beat} lens={l} still={reducedMotion ?? device} id={id} />
      )}
    </section>
  );
}

const readable = (beat: NonNullable<Twin["beat"]>, i: number) => !!beat.you[i] && !!beat.twin[i];

/** The lead to open on: the one with the most notable difference, else II, else the first that can be read. */
export function firstLead(twin: Twin, beat: NonNullable<Twin["beat"]>): number {
  const wanted = [twin.differences.find((d) => d.notable && d.lead)?.lead, twin.segments.find((s) => s.notable && s.leads.length)?.leads[0], "II"];
  for (const w of wanted) {
    const i = w ? beat.leads.indexOf(w) : -1;
    if (i >= 0 && readable(beat, i)) return i;
  }
  return Math.max(0, beat.leads.findIndex((_, i) => readable(beat, i)));
}

/** A segment is marked on a lead when a wave height differs there, or on every lead when its duration does. */
export function marksOn(twin: Twin, lead: string): TwinSegment[] {
  const timed = new Set(twin.differences.filter((d) => d.notable && !d.lead).map((d) => d.segment));
  return twin.segments.filter((s) => s.notable && (s.leads.includes(lead) || timed.has(s.id)));
}

/** Two beats side by side, no marks: Chandan's choice (22 Dec 2026). In testing the marks missed most differences (27 to 51 in
 *  100 for three kinds of finding), and a missing mark reads as "nothing here". The beats, the numbers and the plain caveats stay. */
function Comparison({ twin, beat, lens, still: _still, id }: {
  twin: Twin; beat: NonNullable<Twin["beat"]>; lens: Lens; still: boolean; id: string;
}) {
  const [lead, setLead] = useState(() => firstLead(twin, beat));
  const name = beat.leads[lead];
  const intervals = twin.differences.filter((d) => !d.lead);
  const relaxed = relaxedText(twin);
  const unsure = twin.twin && twin.twin.model_reads_normal === false;
  return (
    <>
      <p className="nt-intro">{INTRO[lens].replace(" Switch between them to see what differs.", "").replace(" Switch between them and watch which part moves.", "")}</p>
      <p className="cal nt-who">{twin.note}</p>
      {unsure && <p className="cal nt-unsure">Our own model is less sure this other ECG is normal, although the cardiologists called it normal. Take small differences between the two lightly.</p>}

      <div className="nt-pair" data-testid="twin-still">
        {([["Your beat", 0], ["Someone else\u2019s normal ECG", 1]] as const).map(([title, k]) => (
          <figure key={title}>
            <figcaption><b>{title}</b><span>lead {name}</span></figcaption>
            <BeatMorph beat={beat} leadIndex={lead} t={k} marks={[]} label={`${title}, lead ${name}.`} ghost={false} />
          </figure>
        ))}
      </div>
      <p className="nt-fine">Both at true paper scale, lined up where the main spike starts. A difference between two people is not, by itself, a finding: your reading above says what was found.</p>

      <LeadPicker twin={twin} beat={beat} lead={lead} onPick={setLead} id={id} />

      {twin.p_wave && !twin.p_wave.compared && twin.p_wave.reason && <p className="nt-fine">{twin.p_wave.reason}</p>}
      <Numbers twin={twin} rows={intervals} lens={lens} />

      <div className="nt-credit">
        <p>
          {personText(twin)}, chosen from {twin.match?.library_size.toLocaleString("en")} normal ECGs
          {lens === "me" ? "." : ` (${twin.match?.n_candidates.toLocaleString("en")} with a similar rate and axis; embedding distance ${twin.match?.distance}).`}
          {relaxed ? ` ${relaxed}` : ""} A random one of them would have served about as well: the match is about rate and axis, not about you.
        </p>
        {twin.attribution && (
          <p>
            Normal ECG {twin.twin?.ecg_id} from{" "}
            <a href={twin.attribution.url} target="_blank" rel="noreferrer">{twin.attribution.source}</a>,{" "}
            {twin.attribution.licence}. Changed by us: {twin.attribution.changes}.
          </p>
        )}
      </div>
    </>
  );
}

function LeadPicker({ twin, beat, lead, onPick, id }: {
  twin: Twin; beat: NonNullable<Twin["beat"]>; lead: number; onPick: (i: number) => void; id: string;
}) {
  return (
    <fieldset>
      <legend className="nt-legend">Lead</legend>
      <div className="nt-leads">
        {beat.leads.map((name, i) => {
          const ok = readable(beat, i);
          const differs = false;
          return (
            <label key={name} title={ok ? undefined : "This lead could not be read"}
              className={`relative inline-flex min-h-9 min-w-11 items-center justify-center gap-1 rounded border px-2 text-[13px] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-heart ${
                i === lead ? "border-heart bg-heart-soft font-semibold text-ink" : "border-line bg-surface text-ink-2"
              } ${ok ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}>
              <input type="radio" name={`${id}-lead`} value={name} checked={i === lead} disabled={!ok} onChange={() => onPick(i)}
                className="nt-radio" />
              {name}
              {differs && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-unsure-mark" />}
              {differs && <span className="sr-only">(differs)</span>}
              {!ok && <span className="sr-only">(could not be read)</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Numbers({ twin, rows, lens }: { twin: Twin; rows: TwinDifference[]; lens: Lens }) {
  const m = twin.match;
  if (!m) return null;
  const n = (v: number | null, unit: string) => (v == null ? "not measured" : `${Math.round(v)}${unit === "°" ? "" : " "}${unit}`);
  const signed = (v: number | null, unit: string) => (v == null ? "" : `${v > 0 ? "+" : ""}${Math.round(v)}${unit === "°" ? "" : " "}${unit}`);
  const rate = m.heart_rate_bpm, axis = m.axis_deg;
  const order = ["pr_ms", "qrs_ms", "qtc_ms"];
  return (
    <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label="The numbers"><table>
      <caption className="nt-legend">The numbers</caption>
      <thead>
        <tr>
          <th scope="col">Measured</th>
          <th scope="col">You</th>
          <th scope="col">Twin</th>
          <th scope="col">Difference</th>
        </tr>
      </thead>
      <tbody>
        {[...rows].sort((a, b) => order.indexOf(a.feature) - order.indexOf(b.feature)).map((d) => (
          <tr key={d.feature}>
            <th scope="row">{INTERVAL[lens][d.feature] ?? d.name}</th>
            <td className="n">{n(d.you, d.unit)}</td>
            <td className="n">{n(d.twin, d.unit)}</td>
            <td className="n">
              {signed(d.diff, d.unit)}
            </td>
          </tr>
        ))}
        <tr>
          <th scope="row">Heart rate</th>
          <td className="n">{n(rate.you, "bpm")}</td>
          <td className="n">{n(rate.twin, "bpm")}</td>
          <td>matched on purpose</td>
        </tr>
        <tr>
          <th scope="row">{lens === "me" ? "Direction of the signal (axis)" : "QRS axis"}</th>
          <td className="n">{n(axis.you, "°")}</td>
          <td className="n">{n(axis.twin, "°")}</td>
          <td>
            {axis.outside_usual_range ? <>{signed(axis.diff, "°")}, yours is outside the usual range</> : "matched on purpose"}
          </td>
        </tr>
      </tbody>
    </table></div>
  );
}
