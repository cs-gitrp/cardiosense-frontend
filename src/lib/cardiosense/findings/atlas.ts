/**
 * The atlas's numbers, read only from snapshots that scripts wrote (never typed in by hand):
 *   atlas/prevalence.json   scripts/make-atlas-data.mjs from PTB-XL's ptbxl_database.csv + scp_statements.csv
 *   atlas/model-test.json   scripts/make-atlas-data.mjs from the backend bundle (ptbxl71-combined) test results
 *   atlas/examples.json     scripts/make-atlas-data.mjs: which fold-10 records are shown (files in public/atlas/)
 */
import examplesJson from "./atlas/examples.json";
import modelJson from "./atlas/model-test.json";
import prevalenceJson from "./atlas/prevalence.json";

export interface Prevalence {
  records: number;
  share: number;
  rank: number;
  testRecords: number;
  description: string;
  kind: string;
}
export interface ModelTest {
  name: string;
  auc: number;
  aucCi95: [number, number];
  positives: number;
  n: number;
  sensitivity: number | null;
  specificity: number | null;
  ppv: number | null;
  threshold: number | null;
  tooFew: boolean;
}
export interface Example {
  ecg_id: number;
  likelihood: number;
  file: string;
  path: string;
  labels: string[];
}

export const PREVALENCE = prevalenceJson as {
  source: string; rule: string; records: number; testFold: number; testRecords: number;
  statements: Record<string, Prevalence>;
};
export const MODEL_TEST = modelJson as unknown as {
  bundle: string; created: string; dataset: string; thresholdRule: string; minPositives: number;
  statements: Record<string, ModelTest>;
};
export const EXAMPLES = examplesJson as { source: string; licence: string; rule: string; statements: Record<string, Example[]> };

export const prevalenceFor = (code: string): Prevalence | undefined => PREVALENCE.statements[code];
export const modelTestFor = (code: string): ModelTest | undefined => MODEL_TEST.statements[code];
export const examplesFor = (code: string): Example[] => EXAMPLES.statements[code] ?? [];
/** The statement's name as the served models report it. Names are locked: never translated. */
export const nameFor = (code: string): string => MODEL_TEST.statements[code]?.name ?? code;

/** Whole numbers with thousands separators, the same on server and client. */
export const count = (n: number) => n.toLocaleString("en-US");
/** A share as a percentage, e.g. 0.0694 -> "6.9%". */
export const share = (p: number, digits = 1) => `${(p * 100).toFixed(digits)}%`;
/** "About N in every 100", rounded; null when it rounds below 1 (say "fewer than 1 in 100" instead). */
export const per100 = (p: number): number | null => (Math.round(p * 100) >= 1 ? Math.round(p * 100) : null);
export const auc3 = (v: number) => v.toFixed(3);

/** The first sentence of a plain explanation, for cards. */
export function firstSentence(text: string): string {
  const m = /^(.+?[.!?])(\s|$)/.exec(text);
  return m ? m[1] : text;
}

/** How many of the test positives were called likely (sensitivity x positives is a whole count by construction). */
export const caught = (m: ModelTest): number | null => (m.sensitivity == null ? null : Math.round(m.sensitivity * m.positives));
