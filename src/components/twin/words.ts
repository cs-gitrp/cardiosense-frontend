/** Every word the normal twin shows, for the three lenses. English only. */
import type { Lens } from "@/lib/prefs/prefs";
import type { SegmentId, Twin, TwinDifference } from "./types";

export const TITLE = "Next to a normal ECG";

export const INTRO: Record<Lens, string> = {
  me: "Your average heartbeat, next to one from a real person whose ECG doctors called normal and whose heart beats at about your speed. Switch between them to see what differs.",
  learner: "Your median beat and the median beat of the nearest normal ECG at a similar rate and axis, lined up where the QRS starts. Switch between them and watch which part moves.",
  clinician: "Median beat beside the nearest cardiologist-labelled normal ECG (PTB-XL), matched on rate and frontal axis and nearest in the model's embedding. Aligned at QRS onset, 0.05 to 150 Hz, PR-segment baseline.",
};

export const SEGMENT: Record<Lens, Record<SegmentId, string>> = {
  me: { P: "first small wave", QRS: "main spike", ST: "just after the spike", T: "recovery wave" },
  learner: { P: "P and PR", QRS: "QRS", ST: "ST", T: "T" },
  clinician: { P: "P and PR", QRS: "QRS", ST: "ST", T: "T" },
};

const ms = (v: number) => `${Math.round(v)} ms`;
const mv = (v: number) => `${v.toFixed(2)} mV`;
const flipped = (d: TwinDifference) => d.you * d.twin < 0 && Math.min(Math.abs(d.you), Math.abs(d.twin)) >= 0.03;

/** One difference in a sentence. Learner and Clinician read the API's own sentence; Me gets everyday words. */
export function differenceText(d: TwinDifference, lens: Lens): string {
  if (lens !== "me") return lens === "clinician" ? clinicianText(d) : d.text;
  const more = d.diff > 0;
  const by = d.unit === "ms" ? ms(Math.abs(d.diff)) : mv(Math.abs(d.diff));
  const at = d.lead ? ` in lead ${d.lead}` : "";
  switch (d.feature) {
    case "pr_ms": return `The signal takes ${by} ${more ? "longer" : "less"} to get from the top of your heart to the bottom than in theirs.`;
    case "qrs_ms": return `Your main spike is ${by} ${more ? "wider" : "narrower"}: the signal takes ${more ? "longer" : "less time"} to spread through the bottom of your heart.`;
    case "qtc_ms": return `Your heart takes ${by} ${more ? "longer" : "less"} to reset after each beat, allowing for how fast it beats.`;
    case "p_mv": return flipped(d) ? `Your first small wave points ${more ? "up" : "down"}${at}, theirs points ${more ? "down" : "up"}.` : `Your first small wave is ${by} ${more ? "higher" : "lower"}${at}.`;
    case "t_mv": return flipped(d) ? `Your recovery wave points ${more ? "up" : "down"}${at}, theirs points ${more ? "down" : "up"}.` : `Your recovery wave is ${by} ${more ? "higher" : "lower"}${at}.`;
    case "st60_mv": return `The line just after your main spike sits ${by} ${more ? "higher" : "lower"}${at}.`;
    case "r_mv": return `Your main spike is ${by} ${more ? "taller" : "shorter"}${at}.`;
    case "s_mv": return `The dip after your main spike is ${by} ${more ? "deeper" : "shallower"}${at}.`;
    case "q_mv":
      if (d.only_downward === "both") return `Your main spike and theirs both point only downward${at}.`;
      if (d.only_downward) return d.only_downward === "you" ? `Your main spike points only downward${at}, theirs does not.` : `Their main spike points only downward${at}, yours does not.`;
      return `The dip before your main spike is ${by} ${more ? "deeper" : "shallower"}${at}.`;
  }
}

function clinicianText(d: TwinDifference): string {
  const f = (v: number) => (d.unit === "ms" ? ms(v) : mv(v));
  const sign = d.diff > 0 ? "+" : "-";
  return `${d.name}${d.lead ? ` ${d.lead}` : ""}: ${f(d.you)} vs ${f(d.twin)} (${sign}${f(Math.abs(d.diff))}; normal pairs within ${f(d.usual)}).`;
}

export const INTERVAL: Record<Lens, Partial<Record<TwinDifference["feature"], string>>> = {
  me: { pr_ms: "Top to bottom (PR)", qrs_ms: "Main spike (QRS)", qtc_ms: "Reset time (QTc)" },
  learner: { pr_ms: "PR interval", qrs_ms: "QRS duration", qtc_ms: "QTc (Fridericia)" },
  clinician: { pr_ms: "PR", qrs_ms: "QRS", qtc_ms: "QTcF" },
};

export function personText(t: Twin): string {
  const p = t.twin;
  if (!p) return "";
  const who = p.sex === "f" ? "woman" : p.sex === "m" ? "man" : "person";
  const age = p.age == null ? "" : p.age >= 90 ? ", aged 90 or over" : `, aged ${p.age}`;
  return `A ${who}${age}`;
}

const RELAXED: Record<string, string> = { age: "your age", sex: "your sex", rate_and_axis: "your exact heart rate and axis" };
export function relaxedText(t: Twin): string | null {
  const r = (t.match?.relaxed ?? []).map((k) => RELAXED[k]).filter(Boolean);
  if (!r.length) return null;
  return `No normal ECG in the library matched ${r.join(" and ")} as well, so this is the closest without that.`;
}

export const UNAVAILABLE_TITLE: Record<string, string> = {
  refused: "Not compared: this ECG could not be read",
  needs_full_12_leads: "Not compared: this needs all 12 leads for 10 seconds",
  photo: "Not compared: this ECG was read from a photo or scan",
  child: "Not compared: the normal ECGs are all from adults",
  not_measured: "Not compared: the average beat could not be measured",
  no_close_rate: "No normal ECG beats at your speed",
  no_close_axis: "No normal ECG is close enough",
  no_close_match: "No normal ECG is close enough",
};

export const NOT_SAVED = "This reading was saved before the comparison existed. Read the ECG again to see it.";
export const NOT_HERE = "The comparison is not available on this server right now. The rest of the reading is not affected.";
export const NOTHING_LARGE: Record<Lens, string> = {
  me: "Nothing here differs by more than two healthy people usually do.",
  learner: "No difference here is larger than two normal people usually show.",
  clinician: "No difference exceeds the normal-pair limits (calibrated on PTB-XL fold 9).",
};
export const READS_NORMAL: Record<Lens, string> = {
  me: "Your ECG reads as normal, so there is little to show. What differs below is the ordinary difference between two people.",
  learner: "This ECG reads as normal, so nothing is marked. What differs is ordinary variation between two normal beats.",
  clinician: "Read as normal: no segment is marked. Values are listed for reference only.",
};
