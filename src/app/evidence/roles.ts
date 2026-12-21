import { modelLabel } from "@/lib/cardiosense/reading";
import type { ModelInfo } from "@/lib/cardiosense/types";
import type { useT } from "@/lib/i18n/useT";

/** What each served model is for, in plain words, from its role and input spec (English; the page uses roleText). */
export function roleCopy(m: ModelInfo): string {
  if (m.route) {
    return `Takes over from the ${modelLabel(m.route.replaces).toLowerCase()} when an ECG's baseline wanders by more than ${m.route.above.toFixed(2)} mV (about half of the PTB-XL test ECGs do).`;
  }
  if (m.role === "primary") return `Reads full 12-lead recordings of ${m.input.min_seconds} s or more. The first choice for every ECG it can read.`;
  if (m.input.accepts_missing) return "Reads recordings with leads missing: a 3×4 printout, the six limb leads, or a single lead.";
  return `Reads full 12-lead recordings from ${m.input.min_seconds} s, when the full model can't (shorter strips).`;
}

type T = ReturnType<typeof useT>;
export const kindOf = (m: ModelInfo) => (m.route ? "routed" : m.role === "primary" ? "primary" : m.input.accepts_missing ? "missing" : "short");
export function roleText(m: ModelInfo, t: T): string {
  return t(`hood.ev.models.role.${kindOf(m)}`, { model: m.route ? modelLabel(m.route.replaces).toLowerCase() : "", mv: m.route ? m.route.above.toFixed(2) : "", s: m.input.min_seconds });
}
