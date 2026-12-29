import type { Council } from "./council/types";
import type { Safety, SafetySource } from "./safety";
/**
 * The CardioSense API (backend `api/main.py`, rebuild 2.0), as it answers today.
 * Written from real responses; numbers can be null wherever the API sends NaN/inf.
 */

export type Call = "likely" | "unlikely" | "can't tell";

export interface Statement {
  code: string;
  name: string;
  probability: number;
  /** null when cut-offs were not calibrated for this kind of recording (then only probabilities are shown). */
  call: Call | null;
  threshold: number | null;
  flagged: boolean;
  test_auc: number | null;
  /** For likely calls: how often this call was right on test ECGs, and the word it has earned. Counts are null when
   *  that wasn't measured for this kind of recording; share and ci95 under 10 calls. */
  in_testing?: { word: "likely" | "possible"; right: number | null; calls: number | null; share: number | null; ci95: [number, number] | null } | null;
}

export interface Routing {
  from: string;
  score: string;
  value: number;
  above: number;
}

export interface DiagnosisQuality {
  verdict: QualityVerdict;
  problems: Record<string, string[]>;
  seconds: number;
  noise_check: NoiseCheck;
}

export type DiagnosisStatus = "ok" | "caution" | "refused" | "unavailable";

export interface Diagnosis {
  status: DiagnosisStatus;
  model?: { name: string; version: string } | null;
  statements: Statement[];
  /** refused / unavailable only */
  reason?: string;
  /** Why it was refused, when that needs its own words: "child". */
  code?: string;
  notes?: string[];
  quality?: DiagnosisQuality | null;
  limitations?: string[];
  conformal_alpha?: string | null;
  leads?: { scenario: string; present: string[]; test_macro_auc: number | null };
  routing?: Routing | null;
}

export type QualityVerdict = "good" | "usable" | "unreadable";
export type NoiseCheck = "full" | "limited" | "none";

export interface Quality {
  verdict: QualityVerdict;
  problems: Record<string, string[]>;
  n_leads_with_problems: number;
  not_recorded: string[];
  partly_recorded: string[];
  noise_check: NoiseCheck;
}

export type IntervalKey = "pr_ms" | "qrs_ms" | "qt_ms";

export interface Measurements {
  ok: boolean;
  reason?: string;
  heart_rate_bpm?: number | null;
  rr_ms?: number | null;
  /** The usual gap between beats, for finding them on the trace. rr_ms follows the counted rate (pauses included) and
   *  is the one the QTc goes with. Absent on readings saved before 30 Dec 2026: use rr_ms there. */
  rr_usual_ms?: number | null;
  pr_ms?: number | null;
  qrs_ms?: number | null;
  qt_ms?: number | null;
  qtc_bazett_ms?: number | null;
  qtc_fridericia_ms?: number | null;
  qrs_axis_deg?: number | null;
  beats?: number;
  leads_used?: string[];
  delineation?: {
    mode: string;
    model?: string;
    source?: Partial<Record<IntervalKey, "learned" | "classical" | string>>;
    uncertainty_ms?: Partial<Record<IntervalKey, number | null>>;
    p_waves_probability?: number | null;
  };
  check?: string[];
}

export interface MeasuredFinding {
  code: string;
  name: string;
  value: string;
  definition: string;
  caveat?: string;
}

export interface EcgSummary {
  source: string;
  fs: number;
  seconds: number;
  leads_present: string[];
  leads_missing: string[];
  leads_derived: string[];
  notes: string[];
}

export interface Display {
  fs: number;
  units: string;
  leads: string[];
  signal: (number | null)[][];
}

/** POST /v1/ecg/inspect: the recording without any model. */
export interface Inspection {
  summary: EcgSummary;
  patient: { age: number | string | null; sex: string | null };
  quality: Quality;
  measurements: Measurements;
  display: Display;
}

/** POST /v1/ecg/analyze and GET /v1/samples/{name}/analyze. */
export interface Analysis extends Inspection {
  diagnosis: Diagnosis;
  measured_findings: MeasuredFinding[];
  intended_use: string | null;
  /** Textbook criteria on the measurements (absent in readings saved before 17 Dec 2026). */
  criteria?: Criteria | null;
  /** Three readers of the same ECG (absent in readings saved before 21 Dec 2026). */
  council?: Council | null;
  /** Fixed safety rules (absent in readings saved before 29 Dec 2026). */
  safety?: Safety | null;
}

export type RuleStatus = "met" | "not_met" | "not_measurable";
export type Agreement = "agree" | "model_only" | "rules_only" | "not_measurable" | null;

export interface CriteriaRule {
  rule: string;
  name: string;
  status: RuleStatus;
  values: Record<string, number | string | boolean | null>;
  source: string;
  statements: string[];
  reason?: string;
}

export interface CriteriaStatement {
  code: string;
  rules: string[];
  rules_verdict: RuleStatus;
  model_call: Call | null;
  model_probability: number | null;
  model_calls_it: boolean | null;
  agreement: Agreement;
}

export interface Criteria {
  version?: string;
  rules: CriteriaRule[];
  statements: CriteriaStatement[];
  note?: string;
}

export interface Sample {
  name: string;
  label: string;
  description: string;
  age: string | number | null;
  sex: string | null;
  quality: string;
  heart_rate_bpm: number | null;
  qrs_ms: number | null;
  check: string[];
}

export interface StatementEvidence {
  code: string;
  name: string;
  threshold: number | null;
  test: {
    auc: number | null;
    auc_ci95: [number, number] | null;
    positives: number;
    n: number;
    sensitivity: number | null;
    specificity: number | null;
    ppv: number | null;
  } | null;
  val_positives?: number;
}

export interface ScenarioEvidence {
  macro_auc: number | null;
  statements?: (StatementEvidence | null)[] | null;
}

export interface ModelInfo {
  name: string;
  version: string;
  role: string;
  task: string;
  arch: string[] | string;
  input: { leads: string[]; units: string; min_seconds: number; max_seconds: number; accepts_missing: boolean };
  calibration?: { method: string; fit_on: string } | null;
  threshold_rule?: string;
  test: {
    dataset: string;
    macro_auc: number | null;
    macro_auc_ci95?: { low: number; high: number; n_resamples: number } | null;
    ece?: number | null;
    single_model_macro_auc?: Record<string, number> | null;
    combination_gain?: { vs: string; macro_auc_gain: number; ci95: [number, number] } | null;
    by_scenario?: Record<string, ScenarioEvidence> | null;
  };
  statements: StatementEvidence[];
  limitations?: string[];
  intended_use?: string;
  notes?: string[] | string | null;
  route?: {
    score: string;
    above: number;
    replaces: string;
    evidence?: { dataset: string; auc_served: number; auc_routed: number };
  } | null;
}

export interface ClinicalField {
  form_field: string;
  uci_name: string;
  meaning: string;
  values: string;
  required: "yes" | "no";
  note: string;
  used_by_model: boolean;
}

export interface ClinicalForm {
  fields: ClinicalField[];
  model_loaded: boolean;
}

export interface ClinicalFactor {
  field: string;
  label: string;
  value: string;
  points?: number;
  typical?: string;
  effect: "raises risk" | "lowers risk";
  log_odds: number;
}

export interface ClinicalPrediction {
  /** null when the score can't speak about this person: `applies.reason` says why. */
  probability: number | null;
  /** Who the score is about (absent from servers before 29 Dec 2026). */
  applies?: { to_you: boolean | null; reason: { en: string; hinglish?: string } | null } | null;
  /** What anyone reporting chest pain is told, whatever the score says. */
  care?: { code: string; en: string; hinglish?: string; call?: string; sources?: SafetySource[] } | null;
  calibrated: { applied: boolean; method: string; uncalibrated_probability: number } | null;
  top_factors: ClinicalFactor[];
  warnings: string[];
  model: { config: string; trained_rows: number; code_commit: string };
}

export interface ClinicalCard {
  model_card_markdown: string;
  features_used: string[];
  training_rows: number;
  threshold: number | null;
}
