import rules from "./redflags.json";

/** Emergency symptoms in free text (chest pain, fainting, trouble breathing, a heart attack happening), by the guide's
 * own rules: redflags.json is written from the backend's guide/redflags.py by its ml/tools/export_redflags.py, and
 * redflags.test.ts checks every phrase against the backend's verdict. Runs in the browser: notes never leave it. */
export type RedFlagKind = "chest_pain" | "fainting" | "breathless" | "heart_attack_now";

const rx = (source: string, flags = "u") => new RegExp(source, flags);
const compile = (list: string[][]) => list.map(([kind, source]) => [kind as RedFlagKind, rx(source, "gu")] as const);
const PATTERNS = compile(rules.patterns);
const DEVANAGARI = compile(rules.devanagari);
const NEG_BEFORE = rx(rules.neg_before);
const NEG_AFTER = rx(rules.neg_after);
const NEG_DEVANAGARI = rx(rules.neg_devanagari);

const OTHER = rx("[^\\p{L}\\p{N}_'|\\u0900-\\u097f]+", "gu");

/** Loose spellings brought together: lower case, doubled letters as one, punctuation as clause marks. */
function squeeze(text: string): string {
  const t = text.toLowerCase().replace(/’/g, "'")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/chh/g, "ch")
    .replace(/[,.;:!?()]+/g, " | ")
    .replace(OTHER, " ")
    .replace(/\s+/g, " ").trim();
  return ` ${t} `;
}

/** The first emergency symptom the text mentions and does not deny, or null. */
export function redFlag(text: string | null | undefined): RedFlagKind | null {
  if (!text) return null;
  const t = squeeze(text);
  for (const [kind, pattern] of PATTERNS) {
    for (const m of Array.from(t.matchAll(pattern))) {
      const start = m.index + (m[0].startsWith(" ") ? 1 : 0);
      const before = t.slice(0, start).split(/\||\sbut\s|\slekin\s|\smagar\s|\showever\s/).at(-1) ?? "";
      const after = t.slice(m.index + m[0].length).split("|")[0];
      const denied = NEG_BEFORE.test(` ${before.slice(-40)}`)
        || ((kind === "chest_pain" || kind === "fainting") && NEG_AFTER.test(after));
      if (!denied) return kind;
    }
  }
  for (const [kind, pattern] of DEVANAGARI) {
    for (const m of Array.from(text.matchAll(pattern))) {
      if (!NEG_DEVANAGARI.test(text.slice(m.index + m[0].length))) return kind;
    }
  }
  return null;
}
