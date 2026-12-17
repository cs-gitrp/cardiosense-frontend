/** Everything the See tools need from one reading, computed once. */
import type { Analysis } from "@/lib/cardiosense/types";
import { heartPlan, variantsFrom, type HeartPlan, type Variant } from "./heart";
import { summarizeLoop, vcgFromMedian, type LoopSummary, type Vcg } from "./kors";
import {
  beatTimings,
  detectBeats,
  leadsFromDisplay,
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
      variantCodes: string[];
      /** The API's names for those codes (finding names stay as the API wrote them). */
      variantNames: Record<string, string>;
      /** The lead drawn on the beat strip. */
      stripLead: Lead;
      /** The API's measured frontal QRS axis, for comparison. */
      apiAxisDeg: number | null;
    };

const STRIP_ORDER: Lead[] = ["II", "I", "V5", "V2", "III", "aVF", "V1", "V6", "aVL", "aVR", "V3", "V4"];

export function buildSee(a: Pick<Analysis, "display" | "measurements"> & { diagnosis?: Analysis["diagnosis"] }): SeeData {
  const got = leadsFromDisplay(a.display);
  if (!got.ok) return { ok: false, problem: got.problem, rhythm: null };
  const set = got.set;
  const peaks = detectBeats(set);
  const rhythm = rhythmOf(set, peaks);
  const mb = peaks.length >= 2 ? medianBeat(set, rhythm) : null;
  if (!mb) return { ok: false, problem: peaks.length < 2 ? "no-beats" : "too-short", rhythm: peaks.length ? rhythm : null };
  const timings = beatTimings(mb, a.measurements, rhythm);
  const vcg = vcgFromMedian(mb);
  const loop = vcg ? summarizeLoop(vcg, mb, timings) : null;
  const read = a.diagnosis && (a.diagnosis.status === "ok" || a.diagnosis.status === "caution");
  const { variants, codes, names } = variantsFrom(read ? a.diagnosis?.statements : []);
  const plan = heartPlan(timings, variants, { start: -mb.preMs, end: mb.postMs });
  const stripLead = STRIP_ORDER.find((l) => mb.leads[l]) as Lead;
  const ax = a.measurements?.ok !== false ? a.measurements?.qrs_axis_deg : null;
  return {
    ok: true, set, rhythm, mb, timings, vcg, loop, plan, variants, variantCodes: codes, variantNames: names, stripLead,
    apiAxisDeg: typeof ax === "number" && Number.isFinite(ax) ? ax : null,
  };
}

export * from "./signal";
export * from "./kors";
export * from "./heart";
