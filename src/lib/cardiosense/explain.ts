/**
 * "Why couldn't we read this?": every refusal, quality problem and electrode warning the API can give, turned into a
 * cause, three tips and what the recording still shows. Pure, so every rule is tested. The API's own words stay
 * available as `said` (shown as written, never translated).
 */
import { isChild } from "./safety";
import type { Analysis } from "./types";

export type ProblemKind =
  | "flat" | "noisy" | "wander" | "clipped" | "amplitude"
  | "missing" | "partly" | "swapArms" | "swapArmLeg" | "lowRate" | "short" | "unreadable" | "other";

export interface Problem {
  kind: ProblemKind;
  leads: string[];
  /** The server's words, if the problem came from a sentence it wrote. */
  said?: string;
}

const ISSUE: Record<string, ProblemKind> = {
  "flat line (lead off?)": "flat",
  "very noisy": "noisy",
  "baseline wander": "wander",
  clipped: "clipped",
  "implausible amplitude": "amplitude",
};

export const TIPS: Record<ProblemKind, number> = {
  flat: 3, noisy: 3, wander: 3, clipped: 2, amplitude: 2, missing: 2, partly: 2, swapArms: 2, swapArmLeg: 2,
  lowRate: 2, short: 2, unreadable: 3, other: 0,
};

/** Problems in the order a person should deal with them: what stops the reading first. */
export function explain(a: Analysis): Problem[] {
  const out: Problem[] = [];
  const d = a.diagnosis;
  const q = a.quality;
  // a child's ECG is not a bad recording: the page says why it isn't read, and there is nothing to record again
  if (d.status === "refused" && d.reason && !isChild(d)) {
    if (/shorter than|s long; at least/i.test(d.reason)) out.push({ kind: "short", leads: [], said: d.reason });
    else if (/quality is too poor/i.test(d.reason)) out.push({ kind: "unreadable", leads: [], said: d.reason });
    else if (!/needs all 12 leads/i.test(d.reason)) out.push({ kind: "other", leads: [], said: d.reason });
  }
  const byKind = new Map<ProblemKind, string[]>();
  for (const [lead, issues] of Object.entries(q?.problems ?? {})) {
    for (const issue of issues) {
      const k = ISSUE[issue] ?? null;
      if (!k) continue;
      byKind.set(k, [...(byKind.get(k) ?? []), lead]);
    }
  }
  for (const k of ["flat", "clipped", "amplitude", "noisy", "wander"] as ProblemKind[]) {
    const leads = byKind.get(k);
    if (leads?.length) out.push({ kind: k, leads });
  }
  if (q?.not_recorded?.length) out.push({ kind: "missing", leads: q.not_recorded });
  if (q?.partly_recorded?.length) out.push({ kind: "partly", leads: q.partly_recorded });
  for (const n of d.notes ?? []) {
    if (/^Lead I looks inverted/.test(n)) out.push({ kind: "swapArms", leads: ["I"], said: n });
    else if (/^Lead II looks inverted/.test(n)) out.push({ kind: "swapArmLeg", leads: ["II"], said: n });
  }
  if (q && q.noise_check !== "full") out.push({ kind: "lowRate", leads: [] });
  return out;
}

const ALL = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];

/** Leads with no problem at all, which still carry information; lead II first (the usual rhythm lead). */
export function cleanLeads(a: Analysis, problems: Problem[]): string[] {
  const bad = new Set(problems.filter((p) => p.kind !== "lowRate").flatMap((p) => p.leads));
  const present = a.summary?.leads_present?.length ? a.summary.leads_present : ALL;
  return present.filter((l) => !bad.has(l)).sort((x, y) => (x === "II" ? -1 : y === "II" ? 1 : 0));
}

/** Full-length marks over the problem leads, for the viewer's attribution layer. */
export function problemMarks(a: Analysis, problems: Problem[]): { lead: string; values: number[] }[] {
  const leads = new Set(problems.filter((p) => ["flat", "noisy", "wander", "clipped", "amplitude"].includes(p.kind)).flatMap((p) => p.leads));
  const n = a.display?.signal?.length ?? 0;
  if (!n) return [];
  return (a.display.leads ?? []).filter((l) => leads.has(l)).map((lead) => ({ lead, values: new Array(n).fill(1) }));
}

// ── photos ───────────────────────────────────────────────────────
// A photo refusal comes before any reading: its cause and tips are keyed by the server's code (photo.why.<code>),
// see lib/cardiosense/photo.ts (photoRefusal, REFUSAL_TIPS).

/** unreadable: the leads the reader still traced along at least half of their printed part, lead II first. */
export function photoLeadsRead(r: { leads: Record<string, { recovered: number | null; level: string }> | null }): string[] {
  const ok = Object.entries(r.leads ?? {})
    .filter(([, q]) => q.level === "full" || q.level === "partial" || (q.recovered != null && q.recovered >= 0.5))
    .map(([l]) => l);
  return ALL.filter((l) => ok.includes(l)).sort((x, y) => (x === "II" ? -1 : y === "II" ? 1 : 0));
}
