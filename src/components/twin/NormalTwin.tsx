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
import { BeatMorph, useMorph } from "./BeatMorph";
import type { Twin, TwinDifference, TwinSegment } from "./types";
import {
  differenceText, INTERVAL, INTRO, NOT_HERE, NOT_SAVED, NOTHING_LARGE, personText, READS_NORMAL, relaxedText, SEGMENT,
  TITLE, UNAVAILABLE_TITLE,
} from "./words";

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
    <section aria-labelledby={`${id}-h`} className={`panel space-y-4 p-4 sm:p-5 ${className}`}
      data-state={loading ? "loading" : twin === undefined ? "not_saved" : twin?.status ?? "not_here"}>
      <h2 id={`${id}-h`} className="font-display text-lg font-semibold text-ink">{TITLE}</h2>
      {loading ? (
        <div role="status" className="flex h-64 items-center justify-center rounded border border-line bg-surface-2 text-sm text-ink-3">
          Looking for the nearest normal ECG...
        </div>
      ) : !twin ? (
        <p className="text-sm text-ink-2">{twin === undefined ? NOT_SAVED : NOT_HERE}</p>
      ) : twin.status === "unavailable" || !twin.beat ? (
        <div className="rounded border border-line bg-surface-2 px-4 py-3 text-sm">
          <p className="font-medium text-ink">{UNAVAILABLE_TITLE[twin.reason?.code ?? ""] ?? "Not compared"}</p>
          {twin.reason && <p className="mt-1 text-ink-2">{twin.reason.text}</p>}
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

function Comparison({ twin, beat, lens, still, id }: {
  twin: Twin; beat: NonNullable<Twin["beat"]>; lens: Lens; still: boolean; id: string;
}) {
  const [lead, setLead] = useState(() => firstLead(twin, beat));
  const [shown, setShown] = useState<0 | 1>(0);
  const t = useMorph(shown, still);
  const name = beat.leads[lead];
  const marks = marksOn(twin, name);
  const seg = (s: TwinSegment["id"]) => SEGMENT[lens][s];
  const marked = marks.length ? ` Marked: ${marks.map((m) => seg(m.id)).join(", ")}.` : "";
  const notable = twin.differences.filter((d) => d.notable);
  const intervals = twin.differences.filter((d) => !d.lead);
  const relaxed = relaxedText(twin);
  const draw = (k: number, ghost: boolean, label: string) => (
    <BeatMorph beat={beat} leadIndex={lead} t={k} marks={marks} label={label} ghost={ghost} />
  );
  return (
    <>
      <p className="max-w-3xl text-sm text-ink-2">{INTRO[lens]}</p>
      <p className="max-w-3xl text-sm font-medium text-ink">{twin.note}</p>

      {still ? (
        <div className="grid gap-3 sm:grid-cols-2" data-testid="twin-still">
          {([["Your beat", 0], ["The normal twin", 1]] as const).map(([title, k]) => (
            <figure key={title} className="min-w-0 space-y-1">
              <figcaption className="text-sm font-medium text-ink">{title}, lead {name}</figcaption>
              <div className="overflow-hidden rounded border border-line">{draw(k, false, `${title}, lead ${name}.${marked}`)}</div>
            </figure>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p aria-live="polite" className="text-sm font-medium text-ink">
              Showing {shown ? "the normal twin" : "your beat"}, lead {name}
            </p>
            <button type="button" aria-pressed={shown === 1} className="btn-secondary" onClick={() => setShown(shown ? 0 : 1)}>
              Show the normal twin
            </button>
          </div>
          <div className="overflow-hidden rounded border border-line">
            {draw(t, true, `${shown ? "The normal twin" : "Your beat"}, lead ${name}, with ${shown ? "your beat" : "the normal twin"} dashed behind it.${marked}`)}
          </div>
          <p className="text-xs text-ink-3">
            Solid line: {shown ? "the normal twin" : "you"}. Dashed line: {shown ? "you" : "the normal twin"}. Both start the main spike at the same moment.
          </p>
        </div>
      )}

      {marks.length > 0 && (
        <p className="text-sm text-ink-2">
          <span aria-hidden className="mr-1.5 inline-block h-3 w-3 border border-dashed border-unsure-mark bg-unsure-soft align-[-1px]" />
          Marked in lead {name}, where the two differ more than normal people do: {marks.map((m) => seg(m.id)).join(", ")}.
        </p>
      )}

      <LeadPicker twin={twin} beat={beat} lead={lead} onPick={setLead} id={id} />

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">What differs</h3>
        {twin.status === "reads_normal" ? (
          <p className="text-sm text-ink-2">{READS_NORMAL[lens]}</p>
        ) : notable.length === 0 ? (
          <p className="text-sm text-ink-2">{NOTHING_LARGE[lens]}</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">
            {notable.map((d) => <li key={`${d.feature}-${d.lead}`}>{differenceText(d, lens)}</li>)}
          </ul>
        )}
        {twin.notes
          .filter((n) => !n.startsWith("Your ECG reads as normal") && !n.startsWith("No difference here is larger"))
          .map((n) => <p key={n} className="text-sm text-ink-2">{n}</p>)}
        {twin.status === "ok" && notable.length === 0 && (
          <p className="text-sm text-ink-2">That does not undo the reading: some findings are about rhythm, or are too small to show in one average beat.</p>
        )}
        {twin.status === "ok" && twin.limits && <p className="text-sm text-ink-2">{twin.limits}</p>}
        {twin.p_wave && !twin.p_wave.compared && twin.p_wave.reason && <p className="text-sm text-ink-2">{twin.p_wave.reason}</p>}
      </div>

      <Numbers twin={twin} rows={intervals} lens={lens} />

      <div className="space-y-1 text-xs text-ink-3">
        <p>
          {personText(twin)}, chosen from {twin.match?.library_size.toLocaleString("en")} normal ECGs
          {lens === "me" ? "." : ` (${twin.match?.n_candidates.toLocaleString("en")} with a similar rate and axis; embedding distance ${twin.match?.distance}).`}
          {relaxed ? ` ${relaxed}` : ""}
        </p>
        {twin.attribution && (
          <p>
            Normal ECG {twin.twin?.ecg_id} from{" "}
            <a className="underline" href={twin.attribution.url} target="_blank" rel="noreferrer">{twin.attribution.source}</a>,{" "}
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
      <legend className="mb-1.5 text-sm font-semibold text-ink">Lead</legend>
      <div className="flex flex-wrap gap-1.5">
        {beat.leads.map((name, i) => {
          const ok = readable(beat, i);
          const differs = ok && marksOn(twin, name).length > 0;
          return (
            <label key={name} title={ok ? undefined : "This lead could not be read"}
              className={`relative inline-flex min-h-9 min-w-11 items-center justify-center gap-1 rounded border px-2 text-[13px] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-heart ${
                i === lead ? "border-heart bg-heart-soft font-semibold text-ink" : "border-line bg-surface text-ink-2"
              } ${ok ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}>
              <input type="radio" name={`${id}-lead`} value={name} checked={i === lead} disabled={!ok} onChange={() => onPick(i)}
                className="absolute inset-0 m-0 cursor-inherit appearance-none opacity-0" />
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
    <table className="w-full text-left text-sm">
      <caption className="mb-1 text-left text-sm font-semibold text-ink">The numbers</caption>
      <thead className="text-xs text-ink-3">
        <tr className="border-b border-line">
          <th scope="col" className="py-1.5 pr-2 font-medium">Measured</th>
          <th scope="col" className="py-1.5 pr-2 font-medium">You</th>
          <th scope="col" className="py-1.5 pr-2 font-medium">Twin</th>
          <th scope="col" className="py-1.5 font-medium">Difference</th>
        </tr>
      </thead>
      <tbody className="text-ink-2 [&_td]:py-1.5 [&_td]:pr-2 [&_td]:align-top [&_th]:py-1.5 [&_th]:pr-2 [&_tr]:border-b [&_tr]:border-line">
        {[...rows].sort((a, b) => order.indexOf(a.feature) - order.indexOf(b.feature)).map((d) => (
          <tr key={d.feature}>
            <th scope="row" className="font-medium text-ink">{INTERVAL[lens][d.feature] ?? d.name}</th>
            <td className="tabular">{n(d.you, d.unit)}</td>
            <td className="tabular">{n(d.twin, d.unit)}</td>
            <td className="tabular">
              <span className={d.notable ? "font-semibold text-ink" : ""}>{signed(d.diff, d.unit)}</span>
              <span className="block text-xs text-ink-3">
                {d.notable ? "more than" : "normal people differ by up to"} {Math.round(d.usual)} {d.unit}
                {d.notable ? ", the usual limit" : ""}
              </span>
            </td>
          </tr>
        ))}
        <tr>
          <th scope="row" className="font-medium text-ink">Heart rate</th>
          <td className="tabular">{n(rate.you, "bpm")}</td>
          <td className="tabular">{n(rate.twin, "bpm")}</td>
          <td className="text-xs text-ink-3">matched on purpose</td>
        </tr>
        <tr>
          <th scope="row" className="font-medium text-ink">{lens === "me" ? "Direction of the signal (axis)" : "QRS axis"}</th>
          <td className="tabular">{n(axis.you, "°")}</td>
          <td className="tabular">{n(axis.twin, "°")}</td>
          <td className="text-xs text-ink-3">
            {axis.outside_usual_range ? <span className="text-sm font-semibold text-ink">{signed(axis.diff, "°")}, yours is outside the usual range</span> : "matched on purpose"}
          </td>
        </tr>
      </tbody>
    </table>
  );
}
