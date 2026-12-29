/** The fixed safety rules that come with every reading (backend `cardiosense_ml/safety.py`). Readings saved before
 *  29 Dec 2026 carry none, and a saved file can hold anything, so every part is checked before a screen shows it. */
import type { Lang } from "@/lib/prefs/prefs";
import type { Analysis, Diagnosis } from "./types";

export interface SafetySource { name: string; url: string }
type Said = { en: string; hinglish?: string };
export interface Today extends Said { code: string; rule?: string; value?: number; source?: SafetySource | null; /** false when the number behind it is itself in doubt */ sure?: boolean; /** a watch upload: which strip */ strip?: number; /** and, for a list over many strips, its file */ of?: string }
export interface UnsettledFinding { code: string; name: string; care: "soon" | "urgent"; probability: number; threshold: number; gap: number }
export interface Safety {
  version?: number;
  see_today?: Today[];
  unsettled?: { findings: UnsettledFinding[]; says: Said | null } | null;
  child?: (Said & { sources?: SafetySource[] }) | null;
  /** What the same-day rules could not look at; `says` when the person can check it themselves. */
  unchecked?: { rate?: boolean; qt?: boolean; says?: Said | null; source?: SafetySource | null } | null;
  /** false: nobody said whose heart this is. */
  age_known?: boolean;
}

export const said = (s: Said, lang: Lang) => (lang === "hinglish" && s.hinglish) || s.en;
export const webSource = (s: SafetySource | null | undefined) => (s && typeof s.name === "string" && /^https:\/\//.test(s.url) ? s : null);

const todayList = (list: unknown): Today[] => (Array.isArray(list) ? list.filter((x) => x && typeof x.en === "string" && !!x.en) : []);

/** Measurements that need a doctor the same day. A recording refused for its quality has none; a child's, refused for age, can. */
export function seeToday(d: Diagnosis, s: Safety | null | undefined): Today[] {
  return d.status === "refused" && !isChild(d) ? [] : todayList(s?.see_today);
}

/** The same for one strip of a watch upload, whose rules are listed once for all its strips. */
export const stripToday = (s: Safety | null | undefined, i: number): Today[] => todayList(s?.see_today).filter((x) => x.strip === i);

/** The rate could not be measured, so nothing above it means "checked, and fine": how to count it by hand. */
export function unchecked(s: Safety | null | undefined): { says: Said; source: SafetySource | null } | null {
  const u = s?.unchecked;
  return typeof u?.says?.en === "string" && u.says.en ? { says: u.says, source: webSource(u.source) } : null;
}

const BEHIND: Record<string, string[]> = { FAST: ["heart_rate_bpm"], SLOW: ["heart_rate_bpm"], WIDE_FAST: ["heart_rate_bpm"], LONG_QT: ["qtc_fridericia_ms", "qtc_bazett_ms"], LONG_QT_WIDE: ["qtc_fridericia_ms", "qtc_bazett_ms"] };

/** The analysis with every number a safety line doubts marked as doubted, so no screen prints it as a fact. */
export function withDoubts<T extends Pick<Analysis, "measurements" | "safety">>(a: T): T {
  const keys = todayList(a.safety?.see_today).filter((x) => x.sure === false).flatMap((x) => BEHIND[x.code] ?? []);
  if (!keys.length || !a.measurements) return a;
  return { ...a, measurements: { ...a.measurements, check: Array.from(new Set([...(a.measurements.check ?? []), ...keys])) } };
}

/** Serious findings the reader can't call but that stand clearly above their own cut-off. */
export function unsettled(d: Diagnosis, s: Safety | null | undefined): { findings: UnsettledFinding[]; says: Said | null } | null {
  const u = s?.unsettled;
  if ((d.status !== "ok" && d.status !== "caution") || !Array.isArray(u?.findings)) return null;
  const findings = u.findings.filter((f) => f && typeof f.name === "string" && typeof f.code === "string");
  return findings.length ? { findings, says: typeof u.says?.en === "string" ? u.says : null } : null;
}

export const isChild = (d: Diagnosis) => d.status === "refused" && d.code === "child";
