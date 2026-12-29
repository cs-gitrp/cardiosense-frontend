/**
 * Citations: `[n]` markers in an answer point at `citations[].ref`. A reading field scrolls to and highlights its
 * place on the reading; a finding opens its atlas page; a habit or a guideline opens its source; the model card opens
 * the evidence page.
 */
import { findingFor } from "../cardiosense/findings";
import { learnHref } from "../cardiosense/findings/slug";
import type { Citation } from "./types";

export type Segment = { text: string } | { refs: number[] };

/** Split an answer into text and runs of citation markers ("... range [1][2]."). */
export function segments(answer: string): Segment[] {
  const out: Segment[] = [];
  const re = /\s*((?:\[\d+\])+)/g;
  let last = 0;
  for (const m of Array.from(answer.matchAll(re))) {
    if (m.index! > last) out.push({ text: answer.slice(last, m.index) });
    out.push({ refs: Array.from(m[1].matchAll(/\[(\d+)\]/g)).map((x) => Number(x[1])) });
    last = m.index! + m[0].length;
  }
  if (last < answer.length) out.push({ text: answer.slice(last) });
  return out;
}

/** The fixed safety rules' own sentences, taken out of an answer so they can stand first and apart from what is written
 *  around them. A sentence that isn't there word for word stays where it is. */
export function rulesFirst(answer: string, citations: Citation[]): { rules: Citation[]; rest: string } {
  let rest = answer;
  const rules: Citation[] = [];
  for (const c of citations) {
    if (c.kind !== "safety" || !c.says) continue;
    const stem = c.says.trim().replace(/[.!?]+$/, ""), at = rest.indexOf(stem);
    if (at < 0) continue;
    const after = rest.slice(at + stem.length).replace(/^\s*(?:\[\d+\])*[.!?]*(?:\s*\[\d+\])*/, "");
    rest = `${rest.slice(0, at).trimEnd()} ${after.trimStart()}`.trim();
    rules.push(c);
  }
  return { rules, rest };
}

export type Target =
  | { type: "field"; field: string }
  | { type: "page"; href: string }
  | { type: "external"; href: string }
  | { type: "none" };

const SAFE_URL = /^https:\/\//i;

function external(c: Citation): Target {
  const url = c.url ?? c.sources?.find((s) => s.url)?.url;
  return url && SAFE_URL.test(url) ? { type: "external", href: url } : { type: "none" };
}

export function citationTarget(c: Citation): Target {
  switch (c.kind) {
    case "reading":
    case "finding":
    case "criteria":
      return c.field ? { type: "field", field: c.field } : external(c);
    case "library":
      return c.code && findingFor(c.code) ? { type: "page", href: learnHref(c.code) } : external(c);
    case "site":
      return c.url && /^\/[\w/#-]*$/.test(c.url) ? { type: "page", href: c.url } : { type: "none" };
    case "model_card":
      return { type: "page", href: "/evidence" };
    default: // glossary, habit, anything new: its source
      return external(c);
  }
}

/** Short words for a citation's link: "QRS duration, 133 ms", "Complete right bundle branch block, likely 92%". */
export function citationText(c: Citation): string {
  const name = c.label ?? c.code ?? c.sources?.[0]?.title ?? "";
  const bits = [name.length > 90 ? `${name.slice(0, 88).trimEnd()}…` : name];
  if (c.value) bits.push(c.value);
  if (c.call) bits.push(c.probability ? `${c.call} ${c.probability}` : c.call);
  return bits.filter(Boolean).join(", ");
}
