/**
 * The research desk's register (backend api/research.py): every experiment with the rule written before its answer.
 * Live from GET /v1/research; when that cannot be reached, the copy made when the page was built
 * (data/research-desk.json, scripts/make-hood-data.mjs), and the page says which. The register holds no numbers of
 * its own: each figure was read from its results file by the backend, so the page only rounds them, never converts.
 */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";
import built from "./data/research-desk.json";
import { parseFindings, type Entry } from "./research";

export type DeskStatus = "running" | "passed" | "failed" | "not_adopted" | "partial";
export interface Figure { value: number | null; from?: string; at?: string; missing?: boolean }
export interface Experiment {
  id: string; question: string; rule: string; rule_written: string; rule_source: string;
  status: DeskStatus; ships: boolean | null; arm?: string | null; result: string;
  results_file: string | null; findings_heading: string | null; findings_note?: string;
  numbers?: Record<string, Figure> | null;
}
export interface Desk { commit: string | null; experiments: Experiment[]; findings: string; findings_entries: number; how_this_is_made: string; note?: string }
export type DeskState = { desk: Desk; live: boolean };

export const BUILT = built as unknown as Desk;

export function useDesk(): DeskState {
  const [s, setS] = useState<DeskState>({ desk: BUILT, live: false });
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${API_URL}/v1/research`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Desk | null) => { if (d && Array.isArray(d.experiments) && d.experiments.length) setS({ desk: d, live: true }); })
      .catch(() => { /* the build copy stays, and the page says so */ });
    return () => ctrl.abort();
  }, []);
  return s;
}

/** Plain words for each status, and whether it worked. */
export const STATUS: Record<DeskStatus, { word: string; worked: "yes" | "no" | "open" }> = {
  passed: { word: "Passed", worked: "yes" },
  partial: { word: "Partly", worked: "yes" },
  failed: { word: "Did not work", worked: "no" },
  not_adopted: { word: "Not adopted", worked: "no" },
  running: { word: "Still being measured", worked: "open" },
};

/** A figure as served, rounded only: shares and AUCs look alike, and only the label (served with it) says which. */
export function figure(v: number): string {
  if (Number.isInteger(v)) return v.toLocaleString("en-US");
  const a = Math.abs(v);
  const s = a >= 1 ? v.toFixed(2) : a >= 0.1 ? v.toFixed(2) : v.toPrecision(2);
  return s.replace("-", "−");
}

/** "2026-12-20" -> "20 Dec 2026". */
export function day(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** The log entry an experiment points at (its heading, as served), or undefined when it has none yet. */
export function entryOf(e: Experiment, entries: Entry[]): Entry | undefined {
  if (!e.findings_heading) return undefined;
  const h = e.findings_heading.replace(/^##\s*/, "").replace(/\s*\.\.\.$|…$/, "");
  return entries.find((x) => `${x.date}: ${x.title}`.startsWith(h) || h.startsWith(`${x.date}: ${x.title}`));
}

export const entriesOf = (d: Desk): Entry[] => parseFindings(d.findings);
