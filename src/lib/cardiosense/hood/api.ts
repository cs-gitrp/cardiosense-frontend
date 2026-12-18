/**
 * The evidence endpoints of the API (backend api/main.py: /v1/evidence/subgroups, /v1/failures, /v1/failures/{code}),
 * with the same error kinds as the rest of the app (client.ts's ApiError), so the shared error state explains them.
 */
import { API_URL, ApiError, TIMEOUTS, type ApiErrorKind } from "../client";

export interface Cell {
  n: number; positives: number; auc: number | null; auc_ci95: [number | null, number | null]; too_few: boolean;
  at_cutoff?: { n: number; positives: number; tp: number; fp: number; fn: number; tn: number;
    sensitivity: number | null; specificity: number | null; ppv: number | null } | null;
}
export interface SubgroupStatement { code: string; name: string; train_positives?: number; groups: Record<string, Cell> }
export interface Macro { n: number; answered?: number; statements: number; macro_auc: number | null; ci95: [number, number] | null }
export interface CalibrationBin { low: number; high: number; n: number; mean_predicted: number | null; observed: number | null }
export interface Subgroups {
  dataset: string; model: string; n_boot: number; min_positives: number; country: string; preregistration: string;
  groups: Record<string, { n: number }>;
  dimensions: { sex: string[]; age: string[] };
  statements: SubgroupStatement[];
  macro: Record<string, Macro>;
  common: {
    sex: { statements: string[]; by_group: Record<string, Macro>;
      female_minus_male: { difference: number; ci95: [number, number]; n_female: number; n_male: number } };
    age: { statements: string[]; by_group: Record<string, Macro> };
  };
  calibration: Record<string, { statements: string[]; pairs: number; positives: number; bins: CalibrationBin[] }>;
}

export type FailureKind = "missed" | "false_alarms" | "cant_tell_positives";
export const FAILURE_KINDS: FailureKind[] = ["missed", "false_alarms", "cant_tell_positives"];
export const REASONS = ["poor_quality", "label_uncertain", "related_label", "near_cutoff", "rare", "unexplained"] as const;
export type Reason = (typeof REASONS)[number];

export interface FailureCase {
  ecg_id: number; age: number | null; sex: string | null; labels: Record<string, number>;
  p: number; cutoff: number | null; call: string; quality: { verdict: string | null; problems: Record<string, string[]> };
  bundle: string; routed_mV: number | null; reason: Reason; reasons: Reason[];
}
export interface FailureHead {
  dataset: string; calls: string; show: number; reasons: string[]; rare_below_train_positives: number;
  near_cutoff_logit: number; country: string; preregistration: string;
}
export interface FailureSummary {
  code: string; name: string; positives: number; no_test_positives: boolean; has_calls: boolean;
  counts: Record<FailureKind, number>; rates: Record<string, number | null>;
}
export interface FailureEntry extends FailureHead, FailureSummary {
  n: number; train_positives: number; answered: number; refused: number; negatives_answered?: number; positives_answered?: number;
  cases: Record<FailureKind, FailureCase[]>;
  reason_counts: Record<FailureKind, Record<Reason, number>>;
}
export interface FailureIndex extends FailureHead { statements: FailureSummary[] }

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, TIMEOUTS.read);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { signal: ctrl.signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    if (timedOut) throw new ApiError("timeout", "The reading service did not answer in time.");
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw new ApiError("offline", "This device is offline.");
    throw new ApiError("unreachable", "The reading service could not be reached.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
  if (res.ok) return (await res.json()) as T;
  let body: { error?: string } = {};
  try { body = await res.json(); } catch { /* keep the status */ }
  const kind: ApiErrorKind = res.status === 404 ? "not_found" : res.status === 503 ? "unavailable" : res.status === 429 ? "rate_limited" : "server";
  throw new ApiError(kind, body.error || `The service answered ${res.status}.`, [], res.status);
}

export const getSubgroups = (signal?: AbortSignal) => getJson<Subgroups>("/v1/evidence/subgroups", signal);
export const getFailureIndex = (signal?: AbortSignal) => getJson<FailureIndex>("/v1/failures", signal);
export const getFailures = (code: string, signal?: AbortSignal) => getJson<FailureEntry>(`/v1/failures/${encodeURIComponent(code)}`, signal);
