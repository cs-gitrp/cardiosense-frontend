import { FINDINGS, type Care, type Finding } from "./library";
import { SOURCES } from "./sources";

const BY_CODE = new Map(FINDINGS.map((f) => [f.code, f]));

export function findingFor(code: string): Finding | undefined {
  return BY_CODE.get(code);
}

/** Any of these likely findings needs the emergency banner (if symptoms now). */
export function urgentLikely(codes: string[]): string[] {
  return codes.filter((c) => BY_CODE.get(c)?.care === "urgent");
}

export const CARE_ORDER: Record<Care, number> = { urgent: 0, soon: 1, mention: 2, calm: 3 };

export { FINDINGS, SOURCES };
export type { Care, Finding };
