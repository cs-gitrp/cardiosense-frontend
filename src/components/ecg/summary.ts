/**
 * Plain-language descriptions used for the canvas aria-label and status line.
 */
import { STANDARD_LEADS } from "./leads";
import type { PreparedEcg } from "./data";
import type { EcgLayout, Gain, PaperSpeed } from "./types";

export const LAYOUT_NAMES: Record<EcgLayout, string> = {
  "3x4": "3 by 4 with a rhythm strip",
  "12x1": "12 by 1, every lead full length",
  single: "single lead",
};

export function formatDuration(seconds: number): string {
  if (seconds < 59.95) return `${seconds.toFixed(1)} s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds - m * 60);
  return s === 60 ? `${m + 1} min` : s ? `${m} min ${s} s` : `${m} min`;
}

export function listNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Leads (standard and extra) that have no drawable trace, grouped by reason. */
export function leadGaps(ecg: PreparedEcg): { notRecorded: string[]; flat: string[] } {
  const notRecorded: string[] = [];
  const flat: string[] = [];
  const hasStandard = ecg.byStandard.size > 0;
  if (hasStandard) {
    for (const std of STANDARD_LEADS) {
      const l = ecg.byStandard.get(std);
      if (!l || l.status === "missing") notRecorded.push(std);
      else if (l.status === "flat") flat.push(std);
    }
  }
  for (const l of ecg.leads) {
    if (l.canonical) continue;
    if (l.status === "missing") notRecorded.push(l.label);
    else if (l.status === "flat") flat.push(l.label);
  }
  return { notRecorded, flat };
}

export function describeRecord(opts: {
  ecg: PreparedEcg;
  title: string;
  layout: EcgLayout;
  speed: PaperSpeed;
  gain: Gain;
  singleLead?: string;
}): string {
  const { ecg, title, layout, speed, gain, singleLead } = opts;
  const gaps = leadGaps(ecg);
  const standardShown = ecg.byStandard.size > 0;
  const recorded = standardShown
    ? STANDARD_LEADS.filter((s) => ecg.byStandard.get(s)?.status === "ok").length
    : ecg.leads.filter((l) => l.status === "ok").length;
  const of = standardShown ? 12 : ecg.leads.length;
  const parts = [
    `${title}.`,
    `${formatDuration(ecg.duration)} at ${Math.round(ecg.fs)} Hz.`,
    `${recorded} of ${of} ${standardShown ? "standard " : ""}leads recorded.`,
  ];
  if (gaps.notRecorded.length) parts.push(`Not recorded: ${listNames(gaps.notRecorded)}.`);
  if (gaps.flat.length) parts.push(`Flat signal, likely not recorded: ${listNames(gaps.flat)}.`);
  parts.push(
    `Layout ${layout === "single" && singleLead ? `single lead, ${singleLead}` : LAYOUT_NAMES[layout]}, ${speed} millimetres per second, ${gain} millimetres per millivolt.`,
  );
  return parts.join(" ");
}
