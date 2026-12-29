/**
 * Watch ECGs: what `POST /v1/ecg/watch` and `GET /v1/watch/model` return (backend api/README.md, "Watch ECGs"),
 * and what the watch diary keeps in this browser.
 */
import type { Safety, Today } from "../cardiosense/safety";
import type { Call, DiagnosisStatus } from "../cardiosense/types";
import type { SymptomNote } from "../keep/types";

export type LabelKind =
  | "sinus" | "af" | "high_rate" | "low_rate" | "poor_recording" | "inconclusive" | "unclassified" | "other" | "unknown";

/** The labels a watch gives when it could not classify the recording: these get a reason. Same list as the API. */
export const NEEDS_EXPLAINING: readonly LabelKind[] = ["inconclusive", "poor_recording", "high_rate", "low_rate", "unclassified", "unknown", "other"];

export type BeatClass = "N" | "S" | "V";
export type Strength = "explains" | "may explain";

export interface WatchBeat { t: number; class: BeatClass; p?: number[] }

export interface WatchRule {
  id: string;
  vendor?: string;
  strength: Strength;
  finding: string;
  source: string | null;
  source_kind: string | null;
}

export interface RhythmStatement {
  code: string;
  name: string;
  probability: number;
  call: Call | null;
  threshold: number | null;
  flagged?: boolean;
  test_auc?: number | null;
}

export interface WatchStrip {
  /** Same-day rules this strip met, kept with it. */
  today?: Today[];
  file: string;
  vendor: string;
  recorded: string | null;
  source: string;
  seconds: number;
  fs: number;
  lead: string;
  watch: { label: string | null; kind: LabelKind; classified: boolean; software_version: string | null; device: string | null };
  beats: {
    list: WatchBeat[];
    counts: Record<BeatClass, number>;
    early_beats: number;
    couplets: number;
    longest_run: number;
    bigeminy: boolean;
    trigeminy: boolean;
    beats_in_noisy_parts: number;
    median_beat_mv: number | null;
    classifier: { name: string; version: string } | null;
  };
  rate: { average_bpm: number | null; min_bpm: number | null; max_bpm: number | null };
  irregularity: { nrmssd?: number | null; turning_point_ratio?: number | null; verdict?: string | null; clean_rr?: number; method?: string };
  noise: {
    segments: { start_s: number; end_s: number; issues: string[]; noise_ratio: number }[];
    noisy_seconds: number;
    noisy_fraction?: number;
    verdict: string;
  };
  explanation: {
    applies: boolean;
    reason: string | null;
    rule: string | null;
    source: string | null;
    source_kind: string | null;
    rules_fired: WatchRule[];
    cannot_check: string[];
    summary: string;
    limits_used: string;
  } | null;
  rhythm: {
    status: DiagnosisStatus;
    model?: { name: string; version: string } | null;
    reason?: string | null;
    notes?: string[];
    leads?: { scenario: string; present?: string[]; test_macro_auc: number | null };
    statements?: RhythmStatement[];
    afib_by_10s_window?: { start_s: number; afib_probability: number }[];
  };
  display: { fs: number; units: string; filter?: string; signal: number[] };
  notes: string[];
}

export interface WatchResponse {
  strips: WatchStrip[];
  errors: { file: string; error: string }[];
  /** One list of same-day rules for all the strips, each naming its strip (servers since 29 Dec 2026). */
  safety?: Safety | null;
  summary: { strips: number; needing_explanation: number; explained: number; files_with_errors: number };
  models: { beats: { name: string; version: string } | null; rhythm: { name: string; version: string; lead_i_test_macro_auc: number } | null };
  intended_use: string;
}

interface ClassTest { se: number; ppv: number; tp: number; true: number; called: number }

/** The part of `GET /v1/watch/model` the screens use. */
export interface WatchModelCard {
  beats: {
    name: string;
    version: string;
    test: Record<string, { beats: number; records: number; classes: Record<string, ClassTest> }>;
  };
  rhythm?: { name: string; version: string; lead_i?: { macro_auc: number } };
  rules?: { sources: Record<string, { url: string; kind: string }>; extra_beats_inconclusive?: number; nrmssd_irregular?: number };
  intended_use?: string;
}

/** The beat classifier's standard (AAMI, MIT-BIH DS2) numbers, kept with each strip when it is imported. */
export interface BeatTest {
  test: string;
  model: string;
  pvcSe: number;
  pvcPpv: number;
  pacSe: number;
  pacPpv: number;
}

/** One watch strip on the person's timeline: the light record the diary lists. */
export interface StripMeta {
  id: string;
  profileId: string;
  kind: "watch";
  file: string;
  vendor: string;
  source: string;
  /** ISO 8601 as the watch wrote it (its own clock and offset), or null. */
  recorded: string | null;
  savedAt: string;
  /** "YYYY-MM-DD" on the watch's own clock (or the day it was saved here). */
  day: string;
  label: string | null;
  labelKind: LabelKind;
  seconds: number;
  counts: Record<BeatClass, number>;
  early: number;
  /** False when the beat classifier was not loaded: beats were found but not typed. */
  typed: boolean;
  rate: { avg: number; min: number | null; max: number | null } | null;
  irregular: string | null;
  noise: string;
  noisySeconds: number;
  reason: { applies: boolean; rule: string | null; strength: Strength | null };
  /** `afib`: what this reading called atrial fibrillation, or null when it gave no answer. Absent on strips saved before 25 Dec 2026. */
  rhythm: { status: DiagnosisStatus; likely: { code: string; name: string; probability: number }[]; afib?: Call | null };
  note: SymptomNote | null;
  bytes: number;
  beatTest: BeatTest | null;
}

export interface StoredStrip { id: string; strip: WatchStrip }

export interface SavedStrip { meta: StripMeta; strip: WatchStrip }
