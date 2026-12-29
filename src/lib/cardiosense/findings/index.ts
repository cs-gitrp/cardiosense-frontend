import { FINDINGS, type Care, type Finding } from "./library";
import { SOURCES } from "./sources";

const BY_CODE = new Map(FINDINGS.map((f) => [f.code, f]));

export function findingFor(code: string): Finding | undefined {
  return BY_CODE.get(code);
}

/** What a finding means where no recording is being told about: an atlas page, the lab, a finding that wasn't called likely.
 *  Its plain words (`me`) are written to someone whose ECG shows it, so "there are signs that" would be news about them. */
export function aboutFinding(f: Finding, lang: "en" | "hinglish"): string {
  if (f.code === "NORM") return lang === "en"
    ? "The name for an ECG where no abnormality was seen. It describes one recording; it can’t rule out every heart problem."
    : "Us ECG ka naam jisme koi abnormality nahi dikhi. Yeh sirf ek recording ki baat hai; isse har dil ki problem rule out nahi hoti.";
  return f.me[lang].replace(/^There are signs that /, "A sign that ");
}

/** Any of these likely findings needs the emergency banner (if symptoms now). */
export function urgentLikely(codes: string[]): string[] {
  return codes.filter((c) => BY_CODE.get(c)?.care === "urgent");
}

export const CARE_ORDER: Record<Care, number> = { urgent: 0, soon: 1, mention: 2, calm: 3 };

export { FINDINGS, SOURCES };
export type { Care, Finding };
