/** What leaves the coach with the photo: the checks as they stood, in words and numbers, for the reading to carry. */
import { LAYOUTS, type PhotoLayout } from "@/lib/cardiosense/photo";
import type { Check, CheckName, Reading } from "./checks";
import { hintFor, judge, type CoachBundle, type HintCode, type ModelReading } from "./score";
import { glareLeads } from "./checks";
import { nameLeads, type CoachLayout, type Lead } from "./layouts";

export type HowTaken = "auto" | "manual" | "chosen";
export interface CoachWarning { code: HintCode; text: string; leads: Lead[] }

export interface CoachReport {
  version: 1;
  /** ISO time the photo was taken or chosen. */
  at: string;
  how: HowTaken;
  /** Where the picture came from: the phone's still camera, a frame of its video, or a file. */
  source: "photo" | "video" | "file";
  width: number | null;
  height: number | null;
  /** Null when the picture could not be checked here (a PDF, a format this browser cannot open). */
  checked: boolean;
  passed: boolean;
  /** 0 to 1, the ring's value for this picture. */
  quality: number | null;
  warnings: CoachWarning[];
  checks: Record<CheckName, Check> | null;
  pxPerMm: number | null;
  /** The layout the coach is sure of, in the photo reader's own words (what `readPhoto`'s `layout` takes), or null. */
  layout: PhotoLayout | null;
  /** The learned model's expected digitisation SNR; null unless the model is there and passed its tests. */
  predicted: { pageDb: number; leadDb: Partial<Record<Lead, number>>; thresholdDb: number; model: string } | null;
}

const ISSUES: [CheckName, HintCode][] = [["page", "find"], ["whole", "whole"], ["upright", "upright"], ["near", "near"], ["light", "dark"], ["glare", "glare"], ["sharp", "sharp"], ["level", "level"], ["shadow", "shadow"]];

/** What is wrong with a picture already taken, said as a fact rather than as an instruction. */
export function warningText(code: HintCode, leads: Lead[]): string {
  switch (code) {
    case "find": return "We could not find the edges of an ECG page in this photo.";
    case "notEcg": return "This may not be an ECG page: we could not see its grid.";
    case "whole": return "Part of the page is cut off.";
    case "upright": return "The page is sideways or upside down.";
    case "near": return "The page is small in the photo.";
    case "dark": return "The photo is dark.";
    case "glare": return leads.length ? `Glare covers ${nameLeads(leads)}.` : "Glare covers part of the page.";
    case "sharp": return "The photo is blurry.";
    case "level": return "The page was photographed from an angle.";
    case "shadow": return "A shadow falls across the page.";
    case "learned": return leads.length ? `${nameLeads(leads)} may be read poorly.` : "This photo may be read poorly.";
    default: return hintFor(code, null);
  }
}

export function photoLayout(l: CoachLayout | null): PhotoLayout | null {
  return l && (LAYOUTS as readonly string[]).includes(l) ? (l as PhotoLayout) : null;
}

export function makeReport(a: { reading: Reading; model: ModelReading | null; bundle: CoachBundle | null; how: HowTaken; source: CoachReport["source"]; at?: Date }): CoachReport {
  const { reading: r, bundle: b } = a;
  // a photo's two readings are of the same picture whatever their clocks say
  const m = a.model ? { ...a.model, at: r.at } : null;
  const v = judge(r, m, b);
  const upright = v.layout && m && m.turnSure >= 0.8 ? m.turn === 0 : r.checks.upright.ok;
  const warnings: CoachWarning[] = [];
  for (const [name, code] of ISSUES) {
    if (name === "upright" ? upright : r.checks[name].ok) continue;
    const leads = code === "glare" && r.light && r.page && v.layout && m ? glareLeads(r.light, r.page.quad, v.layout, m.block) : [];
    warnings.push({ code, text: warningText(code, leads), leads });
    if (name === "page") break;
  }
  if (v.worst === "notEcg") warnings.unshift({ code: "notEcg", text: warningText("notEcg", []), leads: [] });
  if (m && m.pageDb !== null && b && m.pageDb < b.threshold_db && !warnings.some((w) => w.code === "find" || w.code === "notEcg")) {
    const weak = Object.entries(m.leadDb ?? {}).filter(([, d]) => d! < b.threshold_db - 2).map(([l]) => l as Lead);
    warnings.push({ code: "learned", text: warningText("learned", weak), leads: weak });
  }
  return {
    version: 1, at: (a.at ?? new Date()).toISOString(), how: a.how, source: a.source, width: r.width, height: r.height,
    checked: true, passed: warnings.length === 0, quality: v.quality, warnings, checks: r.checks, pxPerMm: r.pxPerMm,
    layout: photoLayout(v.layout),
    predicted: m && b && m.pageDb !== null && m.leadDb ? { pageDb: m.pageDb, leadDb: m.leadDb, thresholdDb: b.threshold_db, model: b.name } : null,
  };
}

/** A file the browser cannot look into: passed on as it is, and said so. */
export function uncheckedReport(at = new Date()): CoachReport {
  return { version: 1, at: at.toISOString(), how: "chosen", source: "file", width: null, height: null, checked: false, passed: false, quality: null, warnings: [], checks: null, pxPerMm: null, layout: null, predicted: null };
}
