/**
 * Attribution overlay: per-lead importance values, normalised per record so
 * the strongest value anywhere in the record is 1 and leads compare fairly.
 */
import { canonicalLeadName } from "./leads";
import type { PreparedEcg, PreparedLead } from "./data";
import type { Attribution } from "./types";

export interface NormalisedAttributions {
  /** Values in [0, 1], same length as the record. */
  byLead: Map<PreparedLead, Float32Array>;
  /** Largest raw value in the record (the 1.0 of the scale). */
  max: number;
  /** False when nothing usable was given or every value is 0. */
  hasSignal: boolean;
  ignored: { lead: string; reason: string }[];
}

function findLead(ecg: PreparedEcg, name: string): PreparedLead | null {
  const std = canonicalLeadName(name);
  if (std) return ecg.byStandard.get(std) ?? null;
  const key = name.trim().toUpperCase();
  return ecg.leads.find((l) => !l.canonical && l.label.toUpperCase() === key) ?? null;
}

export function normaliseAttributions(attrs: readonly Attribution[] | null | undefined, ecg: PreparedEcg): NormalisedAttributions {
  const byLead = new Map<PreparedLead, Float32Array>();
  const ignored: { lead: string; reason: string }[] = [];
  if (!Array.isArray(attrs) || attrs.length === 0) return { byLead, max: 0, hasSignal: false, ignored };

  const accepted: [PreparedLead, Float32Array][] = [];
  let max = 0;
  for (const a of attrs) {
    const name = typeof a?.lead === "string" ? a.lead : String(a?.lead ?? "");
    const lead = findLead(ecg, name);
    if (!lead) {
      ignored.push({ lead: name, reason: "lead not in this record" });
      continue;
    }
    if (lead.status !== "ok") {
      ignored.push({ lead: name, reason: "lead not recorded" });
      continue;
    }
    if (byLead.has(lead) || accepted.some(([l]) => l === lead)) {
      ignored.push({ lead: name, reason: "repeated lead" });
      continue;
    }
    if (!Array.isArray(a.values) || a.values.length !== ecg.n) {
      ignored.push({
        lead: name,
        reason: `expected ${ecg.n} values, got ${Array.isArray(a.values) ? a.values.length : "none"}`,
      });
      continue;
    }
    const out = new Float32Array(ecg.n);
    for (let i = 0; i < ecg.n; i++) {
      const v = a.values[i];
      const x = typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
      out[i] = x;
      if (x > max) max = x;
    }
    accepted.push([lead, out]);
  }

  if (max > 0) {
    for (const [lead, arr] of accepted) {
      for (let i = 0; i < arr.length; i++) arr[i] = arr[i] / max;
      byLead.set(lead, arr);
    }
  } else {
    for (const [lead, arr] of accepted) byLead.set(lead, arr);
  }
  return { byLead, max, hasSignal: max > 0, ignored };
}
