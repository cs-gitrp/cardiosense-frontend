/**
 * A watch strip beside the clinic 12-lead's lead I: rate, early beats and rhythm, with the compare page's honest
 * rule that only a change beyond the typical error is called a change.
 *
 *   Rate         the watch's average over its clean beats vs the 12-lead's measured rate. Neither gives an error for
 *                rate, so the compare page's stated rule applies: a change at 10 bpm or more (HR_CHANGE_BPM).
 *   Early beats  the watch counts beats over 30 s; the 12-lead says whether PVCs or PACs are likely over 10 s. The two
 *                are different measures of different moments (early beats come and go), so no change is called:
 *                both are shown.
 *   Rhythm       the rhythm statements both readings make (same model family; the strip read from lead I only).
 *                A rhythm likely on one and unlikely on the other is listed as a difference; any "can't tell" on
 *                either side is not a change.
 */
import { HR_CHANGE_BPM } from "../keep/compare";
import { unitScale } from "../keep/paper";
import type { Analysis, Call } from "../cardiosense/types";
import type { WatchStrip } from "./types";

export const RHYTHM_CODES = ["SR", "AFIB", "AFLT", "STACH", "SBRAD", "SARRH", "SVTAC", "PSVT", "SVARR", "BIGU", "TRIGU", "PACE"] as const;
export const EARLY_CODES = ["PVC", "PAC"] as const;

const fin = (v: number | null | undefined): number | null => (v == null || !Number.isFinite(v) ? null : v);
const read = (s: string) => s === "ok" || s === "caution";

export interface RateCompare { watch: number | null; clinic: number | null; diff: number | null; threshold: number; verdict: "up" | "down" | "same" | "missing" }
export interface EarlyCompare {
  watch: { S: number; V: number; seconds: number; typed: boolean };
  clinic: { code: string; name: string; call: Call | null; probability: number }[];
}
export interface RhythmRow { code: string; name: string; watch: Call | null; clinic: Call | null; pw: number | null; pc: number | null; differs: boolean }
export interface ClinicCompare {
  /** True when the strip is the later of the two. */
  stripLater: boolean;
  rate: RateCompare;
  early: EarlyCompare;
  rhythm: { comparable: boolean; rows: RhythmRow[] };
  /** Nothing changed beyond the rules above. */
  nothingChanged: boolean;
  leadI: boolean;
}

export function compareWithClinic(strip: WatchStrip, clinic: Analysis, stripLater: boolean): ClinicCompare {
  const w = fin(strip.rate?.average_bpm);
  const c = clinic.measurements?.ok ? fin(clinic.measurements.heart_rate_bpm) : null;
  let rate: RateCompare = { watch: w, clinic: c, diff: null, threshold: HR_CHANGE_BPM, verdict: "missing" };
  if (w != null && c != null) {
    const diff = stripLater ? w - c : c - w; // later minus earlier
    rate = { ...rate, diff, verdict: Math.abs(diff) >= HR_CHANGE_BPM ? (diff > 0 ? "up" : "down") : "same" };
  }
  const cs = clinic.diagnosis?.statements ?? [];
  const clinicRead = read(clinic.diagnosis?.status);
  const early: EarlyCompare = {
    watch: { S: strip.beats.counts.S ?? 0, V: strip.beats.counts.V ?? 0, seconds: strip.seconds, typed: !!strip.beats.classifier },
    clinic: clinicRead ? EARLY_CODES.flatMap((code) => {
      const s = cs.find((x) => x.code === code);
      return s ? [{ code, name: s.name, call: s.call, probability: s.probability }] : [];
    }) : [],
  };
  const ws = strip.rhythm?.statements ?? [];
  const comparable = clinicRead && read(strip.rhythm?.status);
  const rows: RhythmRow[] = [];
  if (comparable) {
    for (const code of RHYTHM_CODES) {
      const a = ws.find((x) => x.code === code), b = cs.find((x) => x.code === code);
      if (!a || !b) continue;
      const wc = a.call ?? null, cc = b.call ?? null;
      const differs = (wc === "likely" && cc === "unlikely") || (wc === "unlikely" && cc === "likely");
      if (wc === "likely" || cc === "likely" || differs) rows.push({ code, name: b.name || a.name, watch: wc, clinic: cc, pw: a.probability, pc: b.probability, differs });
    }
  }
  const leadI = (clinic.display?.leads ?? []).some((l) => l.toLowerCase() === "i");
  return {
    stripLater,
    rate,
    early,
    rhythm: { comparable, rows },
    nothingChanged: rate.verdict !== "up" && rate.verdict !== "down" && !rows.some((r) => r.differs),
    leadI,
  };
}

/** Lead I of a 12-lead display as a plain series, in mV, or null when it has no lead I. */
export function leadISeries(display: Analysis["display"]): { fs: number; values: (number | null)[] } | null {
  const col = display.leads.findIndex((l) => l.toLowerCase() === "i");
  if (col < 0) return null;
  const k = unitScale(display.units);
  return { fs: display.fs, values: display.signal.map((row) => (row[col] == null ? null : (row[col] as number) * k)) };
}
