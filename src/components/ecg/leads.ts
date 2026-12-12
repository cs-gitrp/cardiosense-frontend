/**
 * Lead-name mapping. Records arrive with names like "II", "ii", "Lead II",
 * "AVR", "v1" or the European "DII"; everything is matched to the standard
 * twelve by name, never by position.
 */

export const STANDARD_LEADS = [
  "I", "II", "III", "aVR", "aVL", "aVF",
  "V1", "V2", "V3", "V4", "V5", "V6",
] as const;

export type StandardLead = (typeof STANDARD_LEADS)[number];

/** The 3x4 grid: rows of columns. Column c shows seconds [2.5c, 2.5c + 2.5). */
export const GRID_3X4: readonly (readonly StandardLead[])[] = [
  ["I", "aVR", "V1", "V4"],
  ["II", "aVL", "V2", "V5"],
  ["III", "aVF", "V3", "V6"],
];

const ALIASES: Record<string, StandardLead> = {
  I: "I", II: "II", III: "III",
  DI: "I", DII: "II", DIII: "III",
  D1: "I", D2: "II", D3: "III",
  AVR: "aVR", AVL: "aVL", AVF: "aVF",
  V1: "V1", V2: "V2", V3: "V3", V4: "V4", V5: "V5", V6: "V6",
};

/**
 * Map a raw lead name to its standard name, or `null` if it is not one of the
 * standard twelve. Case, surrounding spaces, a "lead" prefix and separators are
 * ignored. A leading minus (an inverted lead such as "-aVR") is NOT the same
 * lead and is never mapped.
 */
export function canonicalLeadName(raw: unknown): StandardLead | null {
  if (typeof raw !== "string") return null;
  let s = raw.trim();
  if (s.startsWith("-") || s.startsWith("−")) return null;
  s = s.replace(/^lead[\s_:-]*/i, "").replace(/[\s_.]/g, "").toUpperCase();
  return ALIASES[s] ?? null;
}

export interface ResolvedLead {
  /** Column index in `EcgData.signal`. */
  index: number;
  /** Name as given in the record (trimmed). */
  raw: string;
  /** Standard name, or null for a non-standard lead. */
  canonical: StandardLead | null;
  /** Name to show on the paper. */
  label: string;
}

export interface LeadResolution {
  /** All usable leads, standard ones first in standard order, then extras in record order. */
  ordered: ResolvedLead[];
  /** Standard name to lead. */
  byStandard: Map<StandardLead, ResolvedLead>;
  /** Standard leads the record does not contain. */
  absent: StandardLead[];
  /** Names that appeared more than once (only the first is used). */
  duplicates: string[];
}

/** Resolve a record's lead list by name. */
export function resolveLeads(leads: readonly unknown[]): LeadResolution {
  const byStandard = new Map<StandardLead, ResolvedLead>();
  const extras: ResolvedLead[] = [];
  const seenExtra = new Set<string>();
  const duplicates: string[] = [];

  leads.forEach((name, index) => {
    const raw = typeof name === "string" ? name.trim() : String(name ?? "").trim();
    const canonical = canonicalLeadName(raw);
    if (canonical) {
      if (byStandard.has(canonical)) {
        duplicates.push(raw);
        return;
      }
      byStandard.set(canonical, { index, raw, canonical, label: canonical });
      return;
    }
    const label = raw || `Lead ${index + 1}`;
    const key = label.toUpperCase();
    if (seenExtra.has(key)) {
      duplicates.push(label);
      return;
    }
    seenExtra.add(key);
    extras.push({ index, raw, canonical: null, label });
  });

  const ordered: ResolvedLead[] = [];
  for (const std of STANDARD_LEADS) {
    const l = byStandard.get(std);
    if (l) ordered.push(l);
  }
  ordered.push(...extras);

  const absent = STANDARD_LEADS.filter((s) => !byStandard.has(s));
  return { ordered, byStandard, absent, duplicates };
}
