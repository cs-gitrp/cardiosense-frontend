/**
 * The research desk's register (backend api/research.py): every experiment with the rule written before its answer.
 * Live from GET /v1/research; when that cannot be reached, the copy made when the page was built
 * (data/research-desk.json, scripts/make-hood-data.mjs), and the page says which. The register holds no numbers of
 * its own: each figure was read from its results file by the backend, so the page only rounds them; a share is
 * written as a percent only where the server says it is one, and a bar sits with the figure it judges.
 */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";
import built from "./data/research-desk.json";
import { parseFindings, type Entry } from "./research";

export type DeskStatus = "running" | "passed" | "failed" | "not_adopted" | "partial";
export type Kind = "share" | "count" | "score" | "measurement" | "flag";
export interface Figure { value: number | null; kind?: Kind; from?: string; at?: string; missing?: boolean; /** set on a bar: the labels of the figures it judges */ bar_for?: string[] }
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

export type Worked = "yes" | "partly" | "no" | "open";
/** Plain words for each status, and whether it worked. Partly is its own answer: some of its checks failed. */
export const STATUS: Record<DeskStatus, { word: string; worked: Worked }> = {
  passed: { word: "Passed", worked: "yes" },
  partial: { word: "Partly", worked: "partly" },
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

/** 0.8098 -> "81%", 0.0472 -> "4.7%"; never rounded up to 100% or down to 0%. */
export function percent(v: number): string {
  if (v < 1 && v >= 0.9995) return "over 99.9%";
  if (v > 0 && v < 0.0005) return "under 0.1%";
  return `${Number((v * 100).toFixed(1))}%`;
}

export interface Shown { label: string; text: string; bar?: string }
/** How one card writes its figures: a share as a percent, anything else as served, and each bar with the figure it
 *  judges. A bar whose figure is not on the card keeps its own place, so it is never lost. */
export function figuresOf(numbers: Experiment["numbers"]): Shown[] {
  const figs = Object.entries(numbers ?? {}).filter(([, f]) => f && typeof f.value === "number" && !f.missing);
  const write = (f: Figure) => (f.kind === "share" ? percent(f.value!) : figure(f.value!));
  const here = new Set(figs.map(([label]) => label)), bars = new Map<string, string>(), placed = new Set<string>();
  for (const [label, f] of figs) {
    if (!Array.isArray(f.bar_for) || !f.bar_for.length || !f.bar_for.every((l) => l !== label && here.has(l) && !bars.has(l))) continue;
    f.bar_for.forEach((l) => bars.set(l, write(f)));
    placed.add(label);
  }
  return figs.filter(([label]) => !placed.has(label)).map(([label, f]) => ({ label, text: write(f), bar: bars.get(label) }));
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
