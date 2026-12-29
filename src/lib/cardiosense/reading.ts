/**
 * Pure helpers that turn API answers into what the screens say. No React here, so every rule is unit-tested.
 */
import { inTesting } from "./words";
import type { Analysis, Call, ClinicalField, Diagnosis, Measurements, Statement } from "./types";

// ── Calls ────────────────────────────────────────────────────────

export interface CallGroups {
  likely: Statement[];
  /** Called likely, but mostly a false alarm in testing: shown as weaker, never hidden. */
  possible: Statement[];
  cantTell: Statement[];
  unlikely: Statement[];
  /** No call: cut-offs were not calibrated for this kind of recording. */
  uncalled: Statement[];
}

const byProbability = (a: Statement, b: Statement) => b.probability - a.probability;

export function groupCalls(statements: Statement[]): CallGroups {
  const g: CallGroups = { likely: [], possible: [], cantTell: [], unlikely: [], uncalled: [] };
  for (const s of statements) {
    const c: Call | null = s.call;
    if (c === "likely") (inTesting(s).word === "possible" ? g.possible : g.likely).push(s);
    else if (c === "can't tell") g.cantTell.push(s);
    else if (c === "unlikely") g.unlikely.push(s);
    else g.uncalled.push(s);
  }
  g.likely.sort(byProbability);
  g.possible.sort(byProbability);
  g.cantTell.sort(byProbability);
  g.unlikely.sort(byProbability);
  g.uncalled.sort(byProbability);
  return g;
}

export const CALL_COPY = {
  likely: {
    title: "Likely",
    hint: "The models are confident this is present: on held-out test ECGs, statements called this way were right most of the time.",
  },
  cantTell: {
    title: "Can’t tell",
    hint: "Not enough evidence either way to call it: the reader says it doesn’t know rather than guessing. Rare findings often land here even at a low probability, because there were too few examples to rule them out safely.",
  },
  unlikely: {
    title: "Unlikely",
    hint: "The models are confident this is absent.",
  },
  uncalled: {
    title: "Probabilities only",
    hint: "With this set of leads no calls are made: only the probabilities are shown.",
  },
} as const;

/** "97%", "<1%", ">99%": never shows 0% or 100%, which no model can be sure of. */
export function pct(p: number | null | undefined, digits = 0): string {
  if (p == null || !Number.isFinite(p)) return "–";
  if (p < 0.005) return "<1%";
  if (p > 0.995) return ">99%";
  return `${(p * 100).toFixed(digits)}%`;
}

export function auc(v: number | null | undefined): string {
  return v == null || !Number.isFinite(v) ? "–" : v.toFixed(3);
}

// ── Status and notes ─────────────────────────────────────────────

export type Tone = "ok" | "caution" | "refused" | "neutral";

export function statusCopy(d: Diagnosis): { title: string; detail: string; tone: Tone } {
  switch (d.status) {
    case "ok":
      return { title: "Read", detail: "The recording was clear enough to read in full.", tone: "ok" };
    case "caution":
      return {
        title: "Read, with cautions",
        detail: "The recording was read, but something about it calls for extra care. The notes say what.",
        tone: "caution",
      };
    case "refused":
      return {
        title: "Not read",
        detail: d.reason || "The models declined to read this recording.",
        tone: "refused",
      };
    default:
      return {
        title: "No reading available",
        detail: d.reason || "No model is loaded on the server, so only the recording and its measurements are shown.",
        tone: "neutral",
      };
  }
}

const ROUTING_NOTE = /^Baseline wander measured at /;
const CARE_NOTE = "Read these results with extra care.";

/** Splits the diagnosis notes into the routing explanation, the rest, and whether the closing "extra care" line came. */
export function splitNotes(d: Diagnosis): { routing: string | null; notes: string[] } {
  const notes = d.notes ?? [];
  const routing = notes.find((n) => ROUTING_NOTE.test(n)) ?? null;
  // the answer itself already says "probabilities, no verdicts"; the leads it was read from are worth keeping
  return { routing, notes: notes.filter((n) => n !== routing && n !== CARE_NOTE && !/^Cut-offs and can.t-tell calls/.test(n))
    .map((n) => n.replace(/^(Read from .+?)(?:, a kind of recording these models were not measured on|; this kind of recording was not evaluated)\.$/, "$1, an unusual set. Take these results with extra care.")) };
}

export const MODEL_LABELS: Record<string, string> = {
  "ptbxl71-combined": "Full model (ECGFounder + ResNet ×5)",
  "ptbxl71-light": "Light model (ResNet ×5)",
  "ptbxl71-partial": "Missing-leads model",
  "ptbxl71-combined-wander": "Full model, trained with baseline wander",
  "ptbxl71-light-wander": "Light model, trained with baseline wander",
};

export function modelLabel(name: string | null | undefined): string {
  if (!name) return "No model";
  return MODEL_LABELS[name] ?? name;
}

export const SCENARIO_COPY: Record<string, string> = {
  full: "all 12 leads",
  print3x4: "a 3×4 printout (each lead for 2.5 s, plus a rhythm strip)",
  limb6: "the six limb leads only",
  lead1: "lead I only (as a smartwatch records)",
  other: "an unusual set of leads",
};

// ── Measurements ─────────────────────────────────────────────────

export interface MeasurementRow {
  key: string;
  label: string;
  value: string;
  unit: string;
  /** Usual adult resting range, for orientation only. */
  usual: string;
  /** The same range as data, so the words around it can be translated. */
  range: { kind: "between"; text: string } | { kind: "under"; n: number } | { kind: "rate" };
  outside: boolean;
  /** The server marked this value impossible or unreliable: it is never shown as a number. */
  doubt?: boolean;
  /** "learned" | "classical" for the intervals. */
  source?: string;
  plusMinus?: string;
}

const r0 = (v: number) => Math.round(v).toString();

const FIELD: Record<string, string> = { hr: "heart_rate_bpm", pr: "pr_ms", qrs: "qrs_ms", qt: "qt_ms", qtcb: "qtc_bazett_ms", qtcf: "qtc_fridericia_ms", axis: "qrs_axis_deg" };

export function measurementRows(m: Measurements, sex?: string | null): MeasurementRow[] {
  if (!m.ok) return [];
  const rows: MeasurementRow[] = [];
  const src = m.delineation?.source ?? {};
  const unc = m.delineation?.uncertainty_ms ?? {};
  const add = (key: string, label: string, v: number | null | undefined, unit: string, usual: string,
    outside: (v: number) => boolean, extra: Partial<MeasurementRow> = {}) => {
    if (v == null || !Number.isFinite(v)) return;
    const under = /^under (\d+)$/.exec(usual);
    const range: MeasurementRow["range"] = under ? { kind: "under", n: Number(under[1]) }
      : usual === "depends on rate" ? { kind: "rate" } : { kind: "between", text: usual };
    const doubt = (m.check ?? []).includes(FIELD[key]);
    rows.push(doubt ? { key, label, value: "–", unit: "", usual, range, outside: false, doubt } : { key, label, value: r0(v), unit, usual, range, outside: outside(v), ...extra });
  };
  const interval = (k: "pr_ms" | "qrs_ms" | "qt_ms") => {
    const u = unc[k];
    return { source: src[k], plusMinus: u != null && Number.isFinite(u) ? `±${r0(u)}` : undefined };
  };
  add("hr", "Heart rate", m.heart_rate_bpm, "bpm", "60–100", (v) => v < 60 || v > 100);
  add("pr", "PR interval", m.pr_ms, "ms", "120–200", (v) => v < 120 || v > 200, interval("pr_ms"));
  add("qrs", "QRS duration", m.qrs_ms, "ms", "under 120", (v) => v >= 120, interval("qrs_ms"));
  add("qt", "QT interval", m.qt_ms, "ms", "depends on rate", () => false, interval("qt_ms"));
  const qtcLimit = (sex ?? "").toLowerCase().startsWith("m") ? 450 : 460;
  add("qtcb", "QTc (Bazett)", m.qtc_bazett_ms, "ms", `under ${qtcLimit}`, (v) => v >= qtcLimit);
  add("qtcf", "QTc (Fridericia)", m.qtc_fridericia_ms, "ms", `under ${qtcLimit}`, (v) => v >= qtcLimit);
  add("axis", "QRS axis", m.qrs_axis_deg, "°", "−30 to +90", (v) => v < -30 || v > 90);
  return rows;
}

// ── Uploads ──────────────────────────────────────────────────────

export const ACCEPTED = [".hea", ".dat", ".mat", ".zip", ".csv", ".tsv", ".txt", ".json", ".npy", ".edf", ".xml", ".dcm"] as const;
const IMAGE = [".png", ".jpg", ".jpeg", ".heic", ".heif", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".pdf"];
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const ext = (name: string) => {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
};

export type UploadCheck =
  | { ok: true; warning: string | null; lonely?: string[] }
  | { ok: false; kind: "empty" | "image" | "unsupported" | "too_large" | "too_many"; message: string; names?: string[]; mb?: number };

/** What the browser can tell before uploading. The server still decides; this only saves a pointless round trip. */
export function checkUpload(files: { name: string; size: number }[]): UploadCheck {
  if (files.length === 0) return { ok: false, kind: "empty", message: "Choose an ECG file first." };
  if (files.length > 60) return { ok: false, kind: "too_many", message: "Upload one ECG at a time (at most 60 files)." };
  if (files.some((f) => IMAGE.includes(ext(f.name)))) {
    return {
      ok: false,
      kind: "image",
      // photos, scans and PDFs go to the photo reader (lib/cardiosense/photo.ts) before this check; what is left here
      // is a picture in a format it can't open, or a picture mixed in with recording files
      message: "Pictures go to the photo reader one at a time, as PNG, JPG, HEIC, WebP or PDF; recording files can’t come with them.",
    };
  }
  const bad = files.filter((f) => !(ACCEPTED as readonly string[]).includes(ext(f.name)));
  if (bad.length) {
    return {
      ok: false,
      kind: "unsupported",
      message: `${bad.map((f) => f.name).join(", ")}: not a format the reader takes. Use WFDB (.hea with .dat or .mat, or a .zip), CSV/TSV/TXT, JSON, .npy, EDF, or a hospital file: GE MUSE, Philips or HL7 aECG (.xml), DICOM (.dcm).`,
      names: bad.map((f) => f.name),
    };
  }
  const total = files.reduce((s, f) => s + f.size, 0);
  if (total > MAX_UPLOAD_BYTES) {
    return { ok: false, kind: "too_large", message: `The files add up to ${(total / 1e6).toFixed(0)} MB; the limit is 25 MB.`, mb: Math.round(total / 1e6) };
  }
  const names = files.map((f) => f.name.toLowerCase());
  const heads = names.filter((n) => n.endsWith(".hea"));
  const lonely = heads.filter((h) => {
    const stem = h.slice(0, -4);
    return !names.includes(`${stem}.dat`) && !names.includes(`${stem}.mat`);
  });
  if (lonely.length) {
    return { ok: true, warning: `${lonely.join(", ")} usually comes with a .dat or .mat file of the same name: add it too.`, lonely };
  }
  return { ok: true, warning: null };
}

// ── Clinical form ────────────────────────────────────────────────

export type FieldSpec =
  | { type: "choice"; options: { code: string; label: string }[] }
  | { type: "number"; min: number; max: number; unit: string };

/** "1 = typical angina; 2 = atypical angina" -> choices; "18 to 100 years" -> a number range. */
export function fieldSpec(f: ClinicalField): FieldSpec {
  const choices = f.values.split(";").map((p) => p.trim()).filter(Boolean)
    .map((p) => p.match(/^(-?\d+)\s*=\s*(.+)$/))
    .filter((m): m is RegExpMatchArray => m !== null);
  if (choices.length >= 2) return { type: "choice", options: choices.map((m) => ({ code: m[1], label: m[2].trim() })) };
  const range = f.values.match(/^(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)\s*(.*)$/);
  if (range) return { type: "number", min: Number(range[1]), max: Number(range[2]), unit: range[3].trim() };
  return { type: "number", min: -Infinity, max: Infinity, unit: "" };
}

/** The form sends labels ("male", "typical angina", "yes"), which the API accepts as they are listed. */
export function clinicalPayload(fields: ClinicalField[], values: Record<string, string>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const f of fields) {
    const v = (values[f.form_field] ?? "").trim();
    if (!v) continue;
    out[f.form_field] = fieldSpec(f).type === "number" ? Number(v) : v;
  }
  return out;
}

// ── Recording ────────────────────────────────────────────────────

export const SOURCE_COPY: Record<string, string> = {
  wfdb: "WFDB record",
  csv: "CSV/text table",
  json: "JSON",
  npy: "NumPy array",
  edf: "EDF",
  "apple-watch": "Apple Watch export",
  "muse-xml": "GE MUSE file",
  "philips-xml": "Philips ECG file",
  "hl7-aecg": "HL7 aECG file",
  dicom: "DICOM ECG",
};

export function recordingFacts(a: Analysis | Omit<Analysis, "diagnosis" | "measured_findings" | "intended_use">) {
  const s = a.summary;
  return {
    source: SOURCE_COPY[s.source] ?? s.source,
    seconds: `${s.seconds.toFixed(s.seconds < 10 ? 1 : 0)} s`,
    fs: `${s.fs % 1 ? s.fs.toFixed(1) : s.fs} Hz`,
    leads: `${s.leads_present.length} of 12`,
  };
}

/** "When we said likely in testing, it was right 24 times out of 34." Null when it wasn't measured. */
export function testingLine(s: Statement): string | null {
  const x = s.in_testing;
  if (!x || x.right == null || x.calls == null) return null;
  const times = (n: number) => (n === 1 ? "1 time" : `${n} times`);
  if (x.share == null) return `Too few examples to judge: it was called ${times(x.calls)} in testing and was right ${times(x.right)}.`;
  if (x.word === "possible") return `${x.share < 0.5 ? "In testing this was usually a false alarm" : "In testing this was often a false alarm"}: right ${times(x.right)} in ${x.calls}. Worth asking a doctor about.`;
  return `When we said likely in testing, it was right ${times(x.right)} out of ${x.calls}.`;
}
