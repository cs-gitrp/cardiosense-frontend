/**
 * Tests only: "no invented numbers". Every number a page shows must be a number from its snapshot / API file (as is,
 * as a percentage, or rounded), or a constant written into the reviewed message text itself (definitions such as
 * "0.5 = chance" or "fewer than 10"). Anything else on the page is an invented number.
 */
import { en } from "@/lib/i18n";
import { unknownNumbers } from "@/lib/i18n/locked";

export function numbersIn(v: unknown, out: number[] = []): number[] {
  if (typeof v === "number" && Number.isFinite(v)) {
    out.push(v, Math.abs(v));
    if (Math.abs(v) <= 1) out.push(v * 100, Math.abs(v * 100));
  } else if (typeof v === "string") {
    for (const m of Array.from(v.replace(/(\d),(\d{3})/g, "$1$2").matchAll(/\d+(?:\.\d+)?/g))) out.push(Number(m[0]), -Number(m[0]));
  } else if (Array.isArray(v)) v.forEach((x) => numbersIn(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => numbersIn(x, out));
  return out;
}

/** numbers that the English (and Hinglish) message templates contain themselves */
export const TEMPLATE_NUMBERS = numbersIn(en);

/** The page's numbers that trace to none of the sources. */
export function inventedNumbers(text: string, ...sources: unknown[]): string[] {
  const facts = [...TEMPLATE_NUMBERS, ...sources.flatMap((s) => numbersIn(s))];
  const clean = text.replace(/(\d),(\d{3})/g, "$1$2").replace(/−/g, "-");
  return unknownNumbers(clean, { numbers: facts, names: [] });
}

/** The text of an element with every text node kept apart (textContent glues table cells together). */
export function pageText(el: Element): string {
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === 3) out.push(n.textContent ?? "");
    else n.childNodes.forEach(walk);
  };
  walk(el);
  return out.join(" ");
}
