/** The "twin" block of a reading (backend ml/cardiosense_ml/twin/serve.py, api/README.md "Normal twin"). */
import type { Analysis } from "@/lib/cardiosense/types";

export type SegmentId = "P" | "QRS" | "ST" | "T";
export type Feature = "pr_ms" | "qrs_ms" | "qtc_ms" | "p_mv" | "r_mv" | "s_mv" | "q_mv" | "st60_mv" | "t_mv";
export type Span = [number, number] | null;

export interface TwinSegment {
  id: SegmentId;
  name: string;
  /** false: nothing could be compared here (for P: no steady P wave) */
  compared: boolean;
  /** above 1 = larger than two normal people usually differ */
  score: number | null;
  notable: boolean;
  /** leads whose wave height is notable here (empty when only a duration is) */
  leads: string[];
  /** where the segment lies, ms from QRS onset */
  you_ms: Span;
  twin_ms: Span;
}

export interface TwinDifference {
  segment: SegmentId;
  feature: Feature;
  name: string;
  /** null for intervals, which are measured over all leads */
  lead: string | null;
  you: number;
  twin: number;
  diff: number;
  unit: "ms" | "mV";
  /** the limit for a mark: set so that about 5% of normal ECGs get any mark */
  usual: number;
  score: number;
  notable: boolean;
  /** "q_mv" rows only: whose QRS has no upward wave here (a QS complex). Never describe it as a Q wave. */
  only_downward?: "you" | "twin" | "both" | null;
  text: string;
}

export interface TwinPair { you: number | null; twin: number | null }

export interface Twin {
  version: number;
  status: "ok" | "reads_normal" | "unavailable";
  reason: { code: string; text: string } | null;
  /** model_reads_normal: false = doctors called it normal, our own model was less sure (about 3 in 10 twins) */
  twin: { ecg_id: number; age: number | null; sex: "m" | "f" | null; model_reads_normal: boolean | null } | null;
  match: {
    distance: number;
    n_candidates: number;
    library_size: number;
    tier: string;
    relaxed: string[];
    heart_rate_bpm: TwinPair;
    axis_deg: TwinPair & { diff: number | null; matched_to: number | null; outside_usual_range: boolean };
  } | null;
  beat: {
    fs: number;
    /** sample of QRS onset, the same in both */
    t0_index: number;
    units: string;
    leads: string[];
    /** [lead][time]; null for a lead that could not be read */
    you: ((number | null)[] | null)[];
    twin: ((number | null)[] | null)[];
  } | null;
  segments: TwinSegment[];
  differences: TwinDifference[];
  p_wave: { compared: boolean; reason: string | null } | null;
  notes: string[];
  note: string;
  /** how often marks pointed at the right part in testing; null when there is no comparison */
  limits: string | null;
  attribution: { source: string; licence: string; url: string; changes: string } | null;
}

/** A reading's twin: undefined = the reading has no such field (saved before it existed), null = none on that server. */
export function twinOf(a: Analysis | null | undefined): Twin | null | undefined {
  if (!a || !("twin" in a)) return undefined;
  const t = (a as Analysis & { twin?: Twin | null }).twin;
  if (!t || t.version !== 1 || !["ok", "reads_normal", "unavailable"].includes(t.status)) return null;
  return t.status === "unavailable" || (t.beat && t.twin && t.match) ? t : null;
}
