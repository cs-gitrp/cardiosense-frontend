import type { Analysis } from "@/lib/cardiosense/types";
import data from "./data.json";

/** `heart_age` in readings of full 12-lead ECGs (backend README, "Heart age"). */
export interface HeartAgeReading {
  estimate_years: number;
  interval_90: [number, number];
  calibrated_on: string;
  coverage_test: number;
  coverage_external: [number, number] | null;
  for_your_age: { band: string; coverage_test: number; usual_gap_years: number; middle_90_gap_years: [number, number]; n: number } | null;
  model: { name: string; version: string };
  note: string;
}

export const MIN_AGE = 17;
export const MAX_AGE = 110;

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** The reading's heart age, or null: not a full 12-lead recording, a photo, a child, refused, or an older reading. */
export function heartAgeOf(a: Analysis): HeartAgeReading | null {
  const h = (a as Analysis & { heart_age?: HeartAgeReading | null }).heart_age;
  return h && Array.isArray(h.interval_90) && h.interval_90.length === 2 && h.interval_90.every(isNum) && isNum(h.estimate_years) ? h : null;
}

/** A calendar age heart age can be compared with, or null (files write 300 for "over 89"). */
export function usableAge(age: unknown): number | null {
  const n = typeof age === "string" && age.trim() ? Number(age) : age;
  return isNum(n) && n >= MIN_AGE && n <= MAX_AGE ? Math.floor(n) : null;
}

export type Place = "inside" | "above" | "below";

/** Where the person's own age sits against the range: "above" means the ECG looks older than they are. */
export function placeOf([lo, hi]: [number, number], age: number): Place {
  return age < lo ? "above" : age > hi ? "below" : "inside";
}

type AgeRow = (typeof data)["test"]["byAge"]["75+"];

/** What the test showed for people of this age. */
export function bandOf(age: number): { name: string; row: AgeRow } {
  const bands = data.test.byAge as Record<string, AgeRow>;
  const name = Object.keys(bands).find((b) => {
    const [lo, hi] = b.endsWith("+") ? [Number(b.slice(0, -1)), Infinity] : b.split("-").map(Number);
    return age >= lo && age <= hi;
  });
  return name ? { name, row: bands[name] } : { name: "16-29", row: bands["16-29"] };
}

/** "9 in 10", "8 in 10": a share of people, rounded down so it never promises more than was measured. */
export const inTen = (share: number) => `${Math.floor(share * 10 + 1e-9)} in 10`;
export const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
export const years = (n: number) => (Math.abs(n) < 10 ? n.toFixed(1) : String(Math.round(n)));
export { data as heartAgeData };
