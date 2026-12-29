/** The one line a reading opens with. It never says more than the calls do: "likely" is the strongest word it has. */
import { CARE_ORDER, findingFor } from "./findings";
import { groupCalls } from "./reading";
import { isChild, seeToday, unsettled, type Safety, type UnsettledFinding } from "./safety";
import type { Diagnosis, Statement } from "./types";

export type Answer = {
  kind: "likely" | "today" | "unsettled" | "nothing" | "uncalled" | "refused" | "child" | "unavailable";
  /** Small line above the headline. */
  kick: string;
  head: string;
  /** Plain words under it; null when the caller shows the finding's own text. */
  line: string | null;
  lead: Statement | null;
  also: Statement[];
  /** Called likely but mostly a false alarm in testing: they never lead the page. */
  possible: Statement[];
  /** Serious findings it can't call but that stand clearly above their cut-off: the headline, unless one it is sure of leads. */
  unsettled: UnsettledFinding[];
  counts: { likely: number; possible: number; cantTell: number; unlikely: number; uncalled: number };
};

const COUNT = ["", "One thing", "Two things", "Three things", "Four things", "Five things"];

export function answerOf(d: Diagnosis, safety?: Safety | null): Answer {
  const g = groupCalls(d.statements ?? []);
  const counts = { likely: g.likely.length, possible: g.possible.length, cantTell: g.cantTell.length, unlikely: g.unlikely.length, uncalled: g.uncalled.length };
  const base = { lead: null, also: [] as Statement[], possible: g.possible, unsettled: [] as UnsettledFinding[], counts };
  if (isChild(d)) return { ...base, kind: "child", kick: "This one needs a children's doctor", head: "CardioSense reads adults' hearts.", line: d.reason ?? null };
  if (d.status === "refused") return { ...base, kind: "refused", kick: "Not enough to go on", head: "We couldn't read this one.", line: null };
  if (d.status === "unavailable") return { ...base, kind: "unavailable", kick: "No model answered", head: "The recording is here, unread.", line: null };
  const care = (s: Statement) => CARE_ORDER[findingFor(s.code)?.care ?? "calm"];
  // what matters most comes first; among harmless ones, "normal ECG" says more than "sinus rhythm"
  const order = (s: Statement) => care(s) * 10 + (s.code === "NORM" ? 0 : s.code === "SR" ? 2 : 1);
  const likely = [...g.likely].sort((a, b) => order(a) - order(b) || b.probability - a.probability);
  const c = likely.length ? findingFor(likely[0].code)?.care : undefined;
  const calm = c !== "soon" && c !== "urgent", others = likely.filter((s) => s.code !== "NORM");
  // a serious finding that can't be settled goes ahead of any calm one: "Nothing stood out" above it would be false
  const un = unsettled(d, safety);
  if (un && calm) {
    const n = un.findings.length;
    return { ...base, kind: "unsettled", kick: "Can't tell, and it matters", head: `${COUNT[n] ?? `${n} things`} here need${n === 1 ? "s" : ""} a doctor's eye.`,
      line: un.says?.en ?? "Something here may matter, and this recording alone can't settle it. Show it to a doctor.", also: others, unsettled: un.findings };
  }
  // the same for a rate or a QT that needs a doctor today: "Normal ECG" can't stand over it
  if (calm && seeToday(d, safety).length) return { ...base, kind: "today", kick: "From the measurements", head: "Show this to a doctor today.", line: null, also: others };
  if (likely.length) return { ...base, kind: "likely", kick: c === "urgent" ? "Likely, and needs prompt attention" : c === "soon" ? "Likely, and worth a doctor's look soon" : "Likely", head: likely[0].name, line: null, lead: likely[0], also: likely.slice(1), unsettled: un?.findings ?? [] };
  if (g.uncalled.length) return { ...base, kind: "uncalled", kick: "Probabilities only", head: "Read, but not certain enough to call.", line: "Cut-offs were never set for this kind of recording, so the findings below carry probabilities and no verdicts." };
  if (g.possible.length) return { ...base, kind: "nothing", kick: "Nothing likely", head: "Nothing clear enough to call likely.", line: "Something weaker showed up. In testing, findings like it were mostly false alarms, so treat it as a question for a doctor, not an answer." };
  return { ...base, kind: "nothing", kick: "Nothing likely", head: "Nothing stood out.", line: "Nothing was called likely. That is not the same as a normal ECG: look at what couldn't be told, and at the measurements." };
}
