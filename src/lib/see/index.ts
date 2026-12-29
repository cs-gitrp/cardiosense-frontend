/** Everything the See tools need from one reading, computed once. */
import type { Analysis } from "@/lib/cardiosense/types";
import { findAtria, type AtriaFound } from "./atria";
import { VARIANTS, heartPlan, variantsFrom, type HeartPlan, type Variant } from "./heart";
import { summarizeLoop, vcgFromMedian, type LoopSummary, type Vcg } from "./kors";
import {
  beatTimings,
  detectBeats,
  leadsFromDisplay,
  median,
  medianBeat,
  rhythmOf,
  type BeatTimings,
  type Lead,
  type LeadSet,
  type MedianBeat,
  type Rhythm,
  type SignalProblem,
} from "./signal";

export type SeeData =
  | { ok: false; problem: SignalProblem; rhythm: Rhythm | null }
  | {
      ok: true;
      set: LeadSet;
      rhythm: Rhythm;
      mb: MedianBeat;
      timings: BeatTimings;
      vcg: Vcg | null;
      loop: LoopSummary | null;
      plan: HeartPlan;
      variants: Variant[];
      /** Every P wave, one by one, when second-degree block is likely and the trace really has a signal no beat
       *  followed. The call alone is not enough to show a beat going missing. */
      atria: AtriaFound | null;
      variantCodes: string[];
      /** The API's names for those codes (finding names stay as the API wrote them). */
      variantNames: Record<string, string>;
      /** The lead drawn on the beat strip. */
      stripLead: Lead;
      /** The API's measured frontal QRS axis, for comparison. */
      apiAxisDeg: number | null;
    };

const STRIP_ORDER: Lead[] = ["II", "I", "V5", "V2", "III", "aVF", "V1", "V6", "aVL", "aVR", "V3", "V4"];

const LADDER_LEADS = 6, LOST_CODE = "2AVB";

/** The ladder shows a beat going missing, so beside the model's call it needs: a lost signal in the trace itself; crossing
 *  times that hang together; enough leads to tell a P wave from a T wave (with two it can't, scripts/check-atria.mjs);
 *  no pacemaker answering in the gate's place, and no fibrillation or flutter, which has no P waves to lose. Of 530
 *  PTB-XL recordings all of this held in six: five have AV block in their report, and the sixth, reported as fibrillation,
 *  has the same P wave before each beat, later every time, and then one with no beat after it (20277). */
function lostAtria(set: LeadSet, rhythm: Rhythm, mb: MedianBeat, timings: BeatTimings, called: Variant[]): AtriaFound | null {
  if (called.some((v) => v === "paced" || v === "afib" || v === "aflt") || Object.keys(set.leads).length - set.derived.length < LADDER_LEADS) return null;
  const f = findAtria(set, rhythm, mb, timings);
  return f.ok && f.way && f.row > 0 ? f : null;
}

const wholeRate = ({ beats: b }: Rhythm) => Math.round((60 * (b.length - 1)) / (b[b.length - 1].t - b[0].t));
export interface LostBeats { lost: number; of: number; seconds: number; way: "same" | "growing"; row: number; /** each crossing time in ms, or "lost", in order */ told: string[]; /** beats a minute over the whole recording, pauses counted in */ rate: number }
const lostKept = new WeakMap<object, LostBeats | null>();
/** The beats that go missing in a reading, when the model calls it and the trace shows it; else null. Cheap when it isn't called. */
export function lostBeats(a: Parameters<typeof buildSee>[0]): LostBeats | null {
  if (!a.diagnosis?.statements?.some((s) => s.code === LOST_CODE && s.call === "likely")) return null;
  if (!lostKept.has(a)) {
    const s = buildSee(a), f = s.ok ? s.atria : null;
    lostKept.set(a, f && s.ok ? { lost: f.waves.filter((w) => w.beat === null).length, of: f.waves.length, seconds: Math.round(s.rhythm.seconds), way: f.way!, row: f.row, told: f.waves.map((w) => (w.prMs === null ? "lost" : String(w.prMs))), rate: wholeRate(s.rhythm) } : null);
  }
  return lostKept.get(a)!;
}

export function buildSee(a: Pick<Analysis, "display" | "measurements"> & { diagnosis?: Analysis["diagnosis"] }): SeeData {
  const got = leadsFromDisplay(a.display);
  if (!got.ok) return { ok: false, problem: got.problem, rhythm: null };
  const set = got.set;
  const peaks = detectBeats(set);
  const rhythm = rhythmOf(set, peaks);
  const mb = peaks.length >= 2 ? medianBeat(set, rhythm) : null;
  if (!mb) return { ok: false, problem: peaks.length < 2 ? "no-beats" : "too-short", rhythm: peaks.length ? rhythm : null };
  let timings = beatTimings(mb, a.measurements, rhythm);
  const vcg = vcgFromMedian(mb);
  const loop = vcg ? summarizeLoop(vcg, mb, timings) : null;
  const read = a.diagnosis && (a.diagnosis.status === "ok" || a.diagnosis.status === "caution");
  const said = variantsFrom(read ? a.diagnosis?.statements : []), { codes, names } = said;
  const atria = codes.includes(LOST_CODE) ? lostAtria(set, rhythm, mb, timings, said.variants) : null;
  // averaged over beats whose P wave keeps moving there is none to time; one by one there is, and the heart shows the usual one
  if (atria && timings.pOn === null) {
    const pr = median(atria.waves.flatMap((w) => (w.prMs === null ? [] : [w.prMs]))), pOn = timings.qrsOn - pr;
    timings = { ...timings, pOn, pOff: pOn + Math.min(100, Math.max(50, pr - 40)) };
  }
  // called both second-degree and complete block: where the trace shows signals getting through in step, it isn't complete
  const variants = atria ? VARIANTS.filter((v) => v === "avb2" || (v !== "avb3" && said.variants.includes(v))) : said.variants.filter((v) => v !== "avb2");
  const plan = heartPlan(timings, variants, { start: -mb.preMs, end: mb.postMs });
  const stripLead = STRIP_ORDER.find((l) => mb.leads[l]) as Lead;
  const ax = a.measurements?.ok !== false ? a.measurements?.qrs_axis_deg : null;
  return {
    ok: true, set, rhythm, mb, timings, vcg, loop, plan, variants, atria, variantCodes: codes, variantNames: names, stripLead,
    apiAxisDeg: typeof ax === "number" && Number.isFinite(ax) ? ax : null,
  };
}

export * from "./signal";
export * from "./kors";
export * from "./heart";
export * from "./atria";
