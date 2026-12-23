/** "Show me where": the steps behind a finding, made only from what the reading measured. Each step is one lead's typical
 *  beat with the part that mattered: the second reader's reasons (council) and the textbook rules that were met. No step
 *  is invented: a finding with no measured reasons gets no walk. */
import type { Analysis } from "./types";
import type { CouncilReason } from "./council/types";
import { formatValue } from "@/components/reading/Criteria";

export const LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"] as const;
export type Part = "p" | "pr" | "qrs" | "st" | "t" | "qt" | "beat";
export interface WalkStep { lead: string | null; part: Part; title: string; text: string; usual?: string }

/** The lead a measurement's name points at ("r_V2_mv", "st_slope_V1_mv"), if any. */
export function leadIn(name: string): string | null {
  const m = /(?:^|_)(I{1,3}|aV[RLF]|V[1-6])(?:_|$)/.exec(name);
  return m ? m[1] : null;
}

/** Which part of the beat a measurement is about. */
export function partOf(name: string): Part {
  const n = name.toLowerCase();
  if (/(^|_)(pr|p_?r)(_|$)|pr_ms|pr_interval/.test(n)) return "pr";
  if (/(^|_)p(_|$)|p_wave|p_amp|p_mv|p_ms/.test(n)) return "p";
  if (/qtc?(_|$)|qt_ms/.test(n)) return "qt";
  if (/(^|_)st(_|$)|st_|j60|j_point/.test(n)) return "st";
  if (/(^|_)t(_|$)|t_max|t_min|t_amp|t_wave/.test(n)) return "t";
  if (/qrs|(^|_)[qrs](_|$)|rs_ratio|r_mv|s_mv|q_mv|q_ms|r_v|s_v/.test(n)) return "qrs";
  return "beat";
}

const num = (v: number) => (Math.abs(v) >= 10 ? Math.round(v).toString() : String(Number(v.toFixed(2)))).replace("-", "−");

export function walkSteps(code: string, a: Pick<Analysis, "council" | "criteria">): WalkStep[] {
  const out: WalkStep[] = [];
  const f = a.council?.available ? a.council.findings.find((x) => x.code === code) : undefined;
  for (const r of (f?.classical.reasons ?? []) as CouncilReason[]) {
    const unit = r.unit ? ` ${r.unit}` : "";
    const words = `${r.words[0].toUpperCase()}${r.words.slice(1)}`;
    const measured = r.value != null && Number.isFinite(r.value);
    const toward = r.effect === "lowered" ? "against" : "towards";
    out.push({
      lead: leadIn(r.measurement), part: partOf(r.measurement),
      // an absent value is evidence the second reader was trained to read (no P terminal force is what AF looks like),
      // so it is told as a finding, not as a failed measurement
      title: measured ? `${words}: ${num(r.value!)}${unit}` : `No measurable ${r.words}`,
      text: measured
        ? (r.effect === "lowered" ? "This one spoke against the finding." : "This moved the second reader towards the finding.")
        : `None could be measured on this recording, and the second reader, trained to read an absence too, was moved ${toward} the finding by it. Shaded: where it would be.`,
      usual: r.usual && r.usual.every((u) => u != null && Number.isFinite(u))
        ? (r.usual[0] === r.usual[1] ? `${num(r.usual[0])}${unit}` : `${num(r.usual[0])} to ${num(r.usual[1])}${unit}`) : undefined,
    });
  }
  const st = a.criteria?.statements.find((x) => x.code === code);
  for (const rule of a.criteria?.rules.filter((x) => st?.rules.includes(x.rule) && x.status === "met") ?? []) {
    const keys = Object.keys(rule.values), first = keys.find((k) => leadIn(k)) ?? keys[0] ?? "";
    out.push({
      lead: leadIn(first), part: partOf(first || rule.rule),
      title: `The textbook rule is met: ${rule.name}`,
      text: keys.slice(0, 4).map((k) => formatValue(k, rule.values[k], ["yes", "no"])).join(" · "),
    });
  }
  return out.slice(0, 5);
}

/** The time window of a part, in ms from R, from the beat's own measured timings. */
export function windowOf(part: Part, t: { pOn: number | null; qrsOn: number; qrsOff: number; tOff: number }): [number, number] | null {
  switch (part) {
    case "p": return t.pOn == null ? null : [t.pOn, t.qrsOn];
    case "pr": return t.pOn == null ? null : [t.pOn, t.qrsOn];
    case "qrs": return [t.qrsOn, t.qrsOff];
    case "st": return [t.qrsOff, t.qrsOff + 80];
    case "t": return [t.qrsOff + 80, t.tOff];
    case "qt": return [t.qrsOn, t.tOff];
    default: return null;
  }
}
