/**
 * Validates an `EcgData` record and turns it into per-lead Float32Arrays
 * (NaN = missing sample) that the renderer can index quickly.
 */
import { resolveLeads, STANDARD_LEADS, type StandardLead } from "./leads";
import type { EcgData } from "./types";

/** Why a lead has no trace. "flat" = every sample identical, which no real electrode records. */
export type LeadStatus = "ok" | "missing" | "flat";

export interface PreparedLead {
  label: string;
  canonical: StandardLead | null;
  /** Column in the original signal. */
  index: number;
  values: Float32Array;
  status: LeadStatus;
  /** Share of samples that are present (0..1). */
  recordedFraction: number;
}

/** One row slot in a layout: a lead, or a standard lead the record lacks. */
export interface LeadSlot {
  label: string;
  lead: PreparedLead | null;
}

export interface PreparedEcg {
  fs: number;
  /** Number of samples. */
  n: number;
  /** Seconds. */
  duration: number;
  /** Leads in display order: standard first, then extras. */
  leads: PreparedLead[];
  byStandard: Map<StandardLead, PreparedLead>;
  /** Standard leads the record does not contain at all. */
  absent: StandardLead[];
  /** Things worth telling the reader that do not stop the display. */
  notes: string[];
}

export type PrepareResult =
  | { ok: true; ecg: PreparedEcg }
  | { ok: false; title: string; detail: string };

export const DATA_LIMITS = {
  minFs: 1,
  maxFs: 100_000,
  /** Lead x sample count cap (about 96 MB of Float32). 10 min x 12 leads at 1 kHz is 7.2 M. */
  maxValues: 24_000_000,
} as const;

function fail(title: string, detail: string): PrepareResult {
  return { ok: false, title, detail };
}

export function prepareEcg(data: unknown): PrepareResult {
  if (!data || typeof data !== "object") {
    return fail("No ECG to show", "No recording was provided.");
  }
  const d = data as Partial<EcgData>;
  const fs = d.fs;
  if (typeof fs !== "number" || !Number.isFinite(fs) || fs < DATA_LIMITS.minFs || fs > DATA_LIMITS.maxFs) {
    return fail(
      "This ECG can't be shown",
      `The sampling rate is missing or out of range (got ${String(fs)}). It should be a number of samples per second, such as 500.`,
    );
  }
  if (!Array.isArray(d.leads) || d.leads.length === 0) {
    return fail("This ECG can't be shown", "The recording does not list any leads.");
  }
  if (!Array.isArray(d.signal)) {
    return fail("This ECG can't be shown", "The recording has no signal array.");
  }
  const n = d.signal.length;
  if (n === 0) {
    return fail("No ECG to show", "The recording has no samples.");
  }
  const width = d.leads.length;
  // [lead][time] instead of [time][lead]: as many rows as leads, each row far longer.
  const firstRow = d.signal[0];
  if (n <= width && Array.isArray(firstRow) && firstRow.length > Math.max(4 * width, 16)) {
    return fail(
      "This ECG can't be shown",
      `The signal looks transposed: ${n} rows of ${firstRow.length} values. It should be one row per sample, each row holding one value per lead.`,
    );
  }
  if (n < 2) {
    return fail("No ECG to show", "The recording has only one sample, so there is no trace to draw.");
  }
  if (n * width > DATA_LIMITS.maxValues) {
    const minutes = n / fs / 60;
    return fail(
      "This ECG is too long to show here",
      `It holds ${width} leads over ${minutes.toFixed(1)} minutes. Split it into parts of up to ${Math.floor(
        DATA_LIMITS.maxValues / width / fs / 60,
      )} minutes.`,
    );
  }

  const notes: string[] = [];
  const resolution = resolveLeads(d.leads);
  if (resolution.duplicates.length) {
    notes.push(`Repeated lead names ignored: ${resolution.duplicates.join(", ")}.`);
  }

  const columns = resolution.ordered.map(() => new Float32Array(n));
  const counts = new Array<number>(resolution.ordered.length).fill(0);
  const firstValue = new Array<number>(resolution.ordered.length).fill(NaN);
  const varies = new Array<boolean>(resolution.ordered.length).fill(false);
  const colIndex = resolution.ordered.map((l) => l.index);
  let badRows = 0;

  for (let t = 0; t < n; t++) {
    const row = d.signal[t];
    if (!Array.isArray(row)) {
      badRows++;
      for (let k = 0; k < columns.length; k++) columns[k][t] = NaN;
      continue;
    }
    for (let k = 0; k < columns.length; k++) {
      const v = row[colIndex[k]];
      if (typeof v === "number" && Number.isFinite(v)) {
        columns[k][t] = v;
        if (counts[k] === 0) firstValue[k] = v;
        else if (!varies[k] && v !== firstValue[k]) varies[k] = true;
        counts[k]++;
      } else {
        columns[k][t] = NaN;
      }
    }
  }
  if (badRows === n) {
    return fail("This ECG can't be shown", "None of the samples is a list of lead values.");
  }
  if (badRows > 0) notes.push(`${badRows} malformed sample row${badRows === 1 ? "" : "s"} treated as missing.`);

  const leads: PreparedLead[] = resolution.ordered.map((r, k) => {
    let status: LeadStatus = "ok";
    // A single sample cannot make a line, so it counts as not recorded.
    if (counts[k] < 2) status = "missing";
    else if (!varies[k] && counts[k] > 1) status = "flat";
    return {
      label: r.label,
      canonical: r.canonical,
      index: r.index,
      values: columns[k],
      status,
      recordedFraction: counts[k] / n,
    };
  });

  if (leads.every((l) => l.status !== "ok")) {
    return fail(
      "No ECG to show",
      "Every lead in this recording is empty or a flat line, so there is nothing to draw.",
    );
  }

  const byStandard = new Map<StandardLead, PreparedLead>();
  for (const l of leads) if (l.canonical) byStandard.set(l.canonical, l);

  return {
    ok: true,
    ecg: {
      fs,
      n,
      duration: n / fs,
      leads,
      byStandard,
      absent: resolution.absent,
      notes,
    },
  };
}

/** True when a lead can be drawn (has a varying signal). */
export function isDrawable(lead: PreparedLead | null | undefined): lead is PreparedLead {
  return !!lead && lead.status === "ok";
}

/**
 * Rows for the 12x1 layout: all twelve standard slots (missing ones included,
 * so the reader sees they were not recorded) followed by any extra leads. A
 * record with no standard lead at all just lists its own leads.
 */
export function stripSlots(ecg: PreparedEcg): LeadSlot[] {
  const hasStandard = ecg.byStandard.size > 0;
  const slots: LeadSlot[] = [];
  if (hasStandard) {
    for (const std of STANDARD_LEADS) slots.push({ label: std, lead: ecg.byStandard.get(std) ?? null });
  }
  for (const l of ecg.leads) if (!l.canonical) slots.push({ label: l.label, lead: l });
  return slots;
}

/** Text shown on a panel that has no trace. */
export function emptyPanelText(slot: LeadSlot): string {
  if (!slot.lead || slot.lead.status === "missing") return "not recorded";
  if (slot.lead.status === "flat") return "flat signal · likely not recorded";
  return "";
}

/** Sample value at index i, or null if missing / out of range. */
export function sampleAt(lead: PreparedLead, i: number): number | null {
  if (i < 0 || i >= lead.values.length) return null;
  const v = lead.values[i];
  return Number.isNaN(v) ? null : v;
}
