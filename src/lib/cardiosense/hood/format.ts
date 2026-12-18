/** Number formats for the hood pages. Values come from snapshots and API files; rounding is toFixed (the same as
 * Python's format(), which FINDINGS.md was written with). */
export const dash = "–";
export const f3 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? dash : v.toFixed(3));
export const f2 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? dash : v.toFixed(2));
/** a share as a percentage: 0.729 -> "72.9%" */
export const pc = (v: number | null | undefined, digits = 1) => (v == null || !Number.isFinite(v) ? dash : `${(v * 100).toFixed(digits)}%`);
export const int = (n: number) => n.toLocaleString("en-US");
export const signed3 = (v: number) => (v < 0 ? `−${Math.abs(v).toFixed(3)}` : `+${v.toFixed(3)}`);
export const ci3 = (ci: [number | null, number | null] | null | undefined) =>
  ci && ci[0] != null && ci[1] != null ? `${f3(ci[0])}–${f3(ci[1])}` : dash;
