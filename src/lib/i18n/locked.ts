/**
 * Locked facts: numbers and finding names in any generated or translated text must come from the reading itself.
 * Used to check the guide's answers (and any machine-translated text) before a person sees them.
 */
export type Facts = { numbers: number[]; names: string[] };

const NUM = /(?<![\w.])[-−]?\d+(?:[.,]\d+)?(?![\w.]*\d)/g;

function parse(s: string): number {
  return Number(s.replace("−", "-").replace(",", "."));
}

/** Every number in the text must equal one of the facts' numbers (same value, same precision or coarser). */
export function unknownNumbers(text: string, facts: Facts): string[] {
  const out: string[] = [];
  for (const m of Array.from(text.matchAll(NUM))) {
    const v = parse(m[0]);
    const decimals = (m[0].split(/[.,]/)[1] ?? "").length;
    const ok = facts.numbers.some((f) => Math.abs(Number(f.toFixed(decimals)) - v) < 1e-9);
    if (!ok) out.push(m[0]);
  }
  return out;
}

/** Finding names that the facts require to appear exactly (e.g. after translation) but are missing. */
export function missingNames(text: string, required: string[]): string[] {
  return required.filter((n) => !text.includes(n));
}

export function checkLocked(text: string, facts: Facts, requiredNames: string[] = []): { ok: boolean; unknown: string[]; missing: string[] } {
  const unknown = unknownNumbers(text, facts);
  const missing = missingNames(text, requiredNames);
  return { ok: unknown.length === 0 && missing.length === 0, unknown, missing };
}
