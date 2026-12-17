/** URL-safe slugs for the 71 statement codes ("LAO/LAE" -> "lao-lae", "PRC(S)" -> "prc-s", "ISC_" -> "isc").
 * Same rule as scripts/atlas-lib.mjs (a test checks both agree, and that every slug is unique and reachable). */
import { FINDINGS } from "./library";

export function slugFor(code: string): string {
  return code.toLowerCase().replace(/[/(]/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

const BY_SLUG = new Map(FINDINGS.map((f) => [slugFor(f.code), f.code]));

/** The code a slug stands for, or undefined. Case-insensitive, so /learn/AFIB works too. */
export function codeForSlug(slug: string): string | undefined {
  return BY_SLUG.get(decodeURIComponent(slug).toLowerCase());
}

export const ALL_SLUGS: string[] = Array.from(BY_SLUG.keys());

export function learnHref(code: string): string {
  return `/learn/${slugFor(code)}`;
}
