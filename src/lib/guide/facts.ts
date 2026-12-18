/**
 * The second guard. The server already checks every number in an answer against the reading's facts; the page checks
 * again, with its own list, before a person reads it. If any number is not the reading's (or a usual range, a count
 * of findings, 112), the answer is not shown: a fixed, safe sentence is shown instead.
 */
import { HABITS } from "../cardiosense/habits";
import { findingFor } from "../cardiosense/findings";
import type { Analysis } from "../cardiosense/types";
import { en, hinglish } from "../i18n";
import { checkLocked, type Facts } from "../i18n/locked";
import type { Citation, Tapped } from "./types";

const NUM = /(?<![\w.])[-−]?\d+(?:[.,]\d+)?(?![\w.]*\d)/g;

/** Usual adult ranges as the measurement table and the guide state them, the QTc limits by sex, the emergency number,
 * a 12-lead, and the ends of the probability scale ("<1%", ">99%"). */
export const CONSTANT_NUMBERS = [112, 12, 60, 100, 120, 200, -30, 90, 450, 460, 470, 480, 1, 99, 0];

function numbersIn(text: string, out: number[]) {
  for (const m of Array.from(text.matchAll(NUM))) out.push(Number(m[0].replace("−", "-").replace(",", ".")));
}

function walk(v: unknown, out: number[], depth = 0) {
  if (depth > 8 || v == null) return;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return;
    out.push(v);
    if (v >= 0 && v <= 1) out.push(v * 100); // probabilities, shown as percentages
    if (Math.abs(v) >= 1000) out.push(v / 1000); // milliseconds told in seconds
    return;
  }
  if (typeof v === "string") return numbersIn(v, out);
  if (Array.isArray(v)) {
    for (const x of v) walk(x, out, depth + 1);
    return;
  }
  if (typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "display") walk(x, out, depth + 1);
}

/** Every number an answer about this reading may contain. */
export function readingFacts(a: Analysis, extra: { citations?: Citation[]; tapped?: Tapped | null } = {}): Facts {
  const out: number[] = [...CONSTANT_NUMBERS];
  walk(a, out);
  const st = a.diagnosis?.statements ?? [];
  const count = (c: string) => st.filter((s) => s.call === c).length;
  out.push(st.length, count("likely"), count("can't tell"), count("unlikely"), a.summary?.leads_present?.length ?? 0);
  for (const c of extra.citations ?? []) {
    walk(c, out);
    // a cited source's own numbers (a habit's "150 minutes", a criterion's "120 ms") may be quoted
    if (c.kind === "habit" && c.id) {
      const h = HABITS.find((x) => x.id === c.id);
      if (h) {
        walk(h.slots, out);
        walk((en.learn.habits as Record<string, unknown>)[h.id], out);
        walk((hinglish.learn.habits as Record<string, unknown>)[h.id], out);
      }
    }
    if (c.code) walk(findingFor(c.code), out);
  }
  if (extra.tapped?.t_ms != null) out.push(extra.tapped.t_ms, extra.tapped.t_ms / 1000);
  return { numbers: Array.from(new Set(out)), names: st.map((s) => s.name) };
}

/** Text with its citation markers ([1][2]) taken out: they are links, not numbers. */
export function withoutMarkers(text: string): string {
  return text.replace(/\s*\[\d+\]/g, "");
}

export interface Guarded {
  ok: boolean;
  /** Numbers in the answer that are not the reading's. Never logged with the answer's text. */
  unknown: string[];
}

/** Check one answer before it is shown. */
export function guardAnswer(text: string, facts: Facts): Guarded {
  const r = checkLocked(withoutMarkers(text), facts);
  return { ok: r.ok, unknown: r.unknown };
}
