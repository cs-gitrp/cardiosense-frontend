/** `council` in every analysis since 21 Dec 2026 (backend api/README.md, "The council of readers"). */
import type { Call } from "../types";

export interface CouncilReason {
  /** null when the value could not be measured on this recording (its absence is itself the reason) */
  measurement: string; words: string; value: number | null; unit: string;
  /** the middle 90% among normal training ECGs; not a clinical reference range */
  usual: [number, number] | null;
  effect: "raised" | "lowered" | string; contribution: number; text: string;
}
export interface CouncilFinding {
  code: string; name: string;
  model: { call: Call | null; probability: number | null };
  classical: { call: Call | null; probability: number | null; reason: string | null; reasons: CouncilReason[] };
  rules: { verdict: "met" | "not_met" | "not_measurable" | string | null; call: Call | null; rules: string[]; reason: string | null };
  /** null: the second reader does not cover this finding */
  agreement: "agree" | "disagree" | "can't tell" | null;
  votes: { yes: number; no: number; none: number };
  /** how often the model's call was right on test ECGs when the readers stood like this */
  meaning: { model_right: number; ci95: [number, number]; calls: number; scope: "this finding" | "all findings" } | null;
}
export interface Council {
  available: boolean; reason: string | null; findings: CouncilFinding[];
  summary: { agree_present: string[]; disagree: string[]; cant_tell: string[]; agree_absent: number; not_compared: number };
  note?: string;
}
