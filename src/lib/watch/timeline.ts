/**
 * The diary's timeline: watch strips and clinic 12-lead readings of one person, grouped by day, newest first, with
 * filters for the strips; and the month calendar that marks which days have what.
 */
import { byNewest, dateKey } from "../keep/store";
import type { ReadingMeta } from "../keep/types";
import { hasSymptoms, needsReason, stripDay, stripMoment } from "./strip";
import type { StripMeta } from "./types";

export interface Filters {
  /** Only strips the watch could not classify (Inconclusive, Poor recording, rate out of range...). */
  inconclusive: boolean;
  /** Only strips with a symptom note. */
  symptoms: boolean;
}
export const NO_FILTERS: Filters = { inconclusive: false, symptoms: false };

export function keepStrip(s: StripMeta, f: Filters): boolean {
  return (!f.inconclusive || needsReason(s.labelKind)) && (!f.symptoms || hasSymptoms(s));
}

export const readingDay = (r: ReadingMeta) => r.recordedAt ?? stripDay(null, r.savedAt);

export interface Day {
  day: string;
  /** Newest first within the day. */
  strips: StripMeta[];
  /** The clinic 12-lead readings of that day: the baseline, shown whatever the filters. */
  readings: ReadingMeta[];
}

/** Days newest first. `only` keeps a single day (a tap on the calendar). */
export function buildDays(strips: StripMeta[], readings: ReadingMeta[], f: Filters = NO_FILTERS, only?: string | null): Day[] {
  const map = new Map<string, Day>();
  const at = (d: string) => {
    let x = map.get(d);
    if (!x) map.set(d, (x = { day: d, strips: [], readings: [] }));
    return x;
  };
  for (const s of strips) if (keepStrip(s, f)) at(s.day).strips.push(s);
  for (const r of readings) at(readingDay(r)).readings.push(r);
  const days = Array.from(map.values()).filter((d) => !only || d.day === only);
  for (const d of days) {
    d.strips.sort((a, b) => stripMoment(b) - stripMoment(a));
    d.readings.sort(byNewest);
  }
  return days.sort((a, b) => b.day.localeCompare(a.day));
}

export interface CalendarCell {
  day: string;
  date: number;
  strips: number;
  inconclusive: number;
  readings: number;
  symptoms: boolean;
}
export interface CalendarMonth {
  /** "2026-12" */
  month: string;
  year: number;
  /** 1-12 */
  index: number;
  /** Monday-first weeks; null pads the first and last week. */
  weeks: (CalendarCell | null)[][];
}

/** Every month that has at least one strip or reading, newest first. Counts ignore the filters. */
export function calendar(strips: StripMeta[], readings: ReadingMeta[]): CalendarMonth[] {
  const cells = new Map<string, CalendarCell>();
  const cell = (d: string) => {
    let c = cells.get(d);
    if (!c) cells.set(d, (c = { day: d, date: Number(d.slice(8, 10)), strips: 0, inconclusive: 0, readings: 0, symptoms: false }));
    return c;
  };
  for (const s of strips) {
    const c = cell(s.day);
    c.strips++;
    if (needsReason(s.labelKind)) c.inconclusive++;
    if (hasSymptoms(s)) c.symptoms = true;
  }
  for (const r of readings) {
    const c = cell(readingDay(r));
    c.readings++;
    if (r.note && (r.note.tags.length || r.note.text)) c.symptoms = true;
  }
  const months = Array.from(new Set(Array.from(cells.keys()).map((d) => d.slice(0, 7)))).sort().reverse();
  return months.map((m) => {
    const year = Number(m.slice(0, 4)), index = Number(m.slice(5, 7));
    const days = new Date(Date.UTC(year, index, 0)).getUTCDate();
    const lead = (new Date(Date.UTC(year, index - 1, 1)).getUTCDay() + 6) % 7; // Monday = 0
    const flat: (CalendarCell | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= days; d++) {
      const key = `${m}-${String(d).padStart(2, "0")}`;
      flat.push(cells.get(key) ?? { day: key, date: d, strips: 0, inconclusive: 0, readings: 0, symptoms: false });
    }
    while (flat.length % 7) flat.push(null);
    const weeks: (CalendarCell | null)[][] = [];
    for (let i = 0; i < flat.length; i += 7) weeks.push(flat.slice(i, i + 7));
    return { month: m, year, index, weeks };
  });
}

/** Mixed entries for the My heart timeline: each reading, and each day of strips as one entry. */
export type Entry = { kind: "reading"; at: number; reading: ReadingMeta } | { kind: "stripDay"; at: number; day: string; strips: StripMeta[] };

export function mixedTimeline(readings: ReadingMeta[], strips: StripMeta[]): Entry[] {
  const out: Entry[] = readings.map((r) => ({ kind: "reading", at: dateKey(r), reading: r }));
  const byDay = new Map<string, StripMeta[]>();
  for (const s of strips) byDay.set(s.day, [...(byDay.get(s.day) ?? []), s]);
  byDay.forEach((list, day) => {
    list.sort((a, b) => stripMoment(b) - stripMoment(a));
    out.push({ kind: "stripDay", at: Date.parse(`${day}T12:00:00`), day, strips: list });
  });
  return out.sort((a, b) => b.at - a.at);
}
