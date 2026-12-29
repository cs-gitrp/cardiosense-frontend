/**
 * Heart experiments: one question a person asks their own heart ("after coffee" against "without it"), and the readings
 * laid on each side of it. Pure rules over the light records; nothing here reads a signal or talks to a server.
 *
 *   The number of readings is fixed at the start, and nothing is compared before they are all in. Looking early and
 *   stopping at the first difference finds differences that aren't there (experiment-check.json has how many).
 *   The numbers stay covered while the readings are sorted, so they can't steer the sorting.
 *   A difference is called only when its 95% interval leaves zero out (gap.ts).
 *   A reading taken out of My heart leaves the experiment too: only its id is kept here, never its numbers.
 */
import type { StripMeta } from "../watch/types";
import { stripTime } from "../watch/strip";
import { called, groups, pairs, tAt, variance, type Gap } from "./gap";
import type { Experiment, ReadingMeta } from "./types";

export const EACH = [5, 8, 12] as const;
export const MAX_SIDE = 40;

export type Side = 0 | 1;
export interface Card {
  ref: string;
  kind: "reading" | "strip";
  id: string;
  value: number;
  /** "YYYY-MM-DD", or null when nobody knows. */
  day: string | null;
  at: number | null;
  /** Minutes after midnight on the recorder's own clock. */
  clock: number | null;
  /** When it was kept here: orders the ones without a date. */
  saved: number;
  /** The recording itself has something to see before any experiment. */
  look: boolean;
  /** Heart rate of the same reading, for the QTc check. */
  hr: number | null;
}
export interface DayRow { day: string; cards: [Card | null, Card | null] }
export interface Table {
  sides: [Card[], Card[]];
  /** Same-day experiments: one row a day, oldest first. */
  days: DayRow[];
  /** Still to be sorted: recorded since the question was asked, and before it. */
  fresh: Card[];
  older: Card[];
  out: Card[];
  /** Laid here once, and no longer in My heart. */
  gone: string[];
  /** Readings that count so far: per side, or whole days twice. */
  have: [number, number];
  ready: boolean;
}

export const refOf = (kind: Card["kind"], id: string) => `${kind === "reading" ? "r" : "s"}:${id}`;
const dayOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The readings that can answer the question: this person's own, clean enough to have measured it. */
export function cardsFor(e: Pick<Experiment, "measure" | "profileId">, readings: ReadingMeta[], strips: StripMeta[]): Card[] {
  const cards: Card[] = [];
  for (const r of readings) {
    // a demo or an example is somebody else's heart, and a refused reading measured nothing
    if (r.profileId !== e.profileId || r.source.kind === "demo" || r.source.kind === "example") continue;
    if (r.summary.status !== "ok" && r.summary.status !== "caution") continue;
    const v = r.summary[e.measure];
    if (v == null) continue;
    cards.push({
      ref: refOf("reading", r.id), kind: "reading", id: r.id, value: Math.round(v), day: r.recordedAt,
      at: r.recordedAt ? Date.parse(`${r.recordedAt}T12:00:00`) : null, clock: null, saved: Date.parse(r.savedAt),
      look: r.summary.likely.some((f) => f.code === "AFIB"), hr: r.summary.hr,
    });
  }
  if (e.measure === "hr") for (const s of strips) {
    if (s.profileId !== e.profileId || !s.rate || s.noise === "mostly noisy") continue;
    const at = s.recorded ? Date.parse(s.recorded) : NaN, time = stripTime(s.recorded);
    cards.push({
      ref: refOf("strip", s.id), kind: "strip", id: s.id, value: Math.round(s.rate.avg), day: Number.isNaN(at) ? null : s.day,
      at: Number.isNaN(at) ? null : at, clock: time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : null, saved: Date.parse(s.savedAt),
      look: s.rhythm.afib === "likely" || s.labelKind === "af", hr: Math.round(s.rate.avg),
    });
  }
  return cards.sort((a, b) => (a.at ?? a.saved) - (b.at ?? b.saved) || a.ref.localeCompare(b.ref));
}

export function tableOf(e: Experiment, cards: Card[]): Table {
  const here = new Set(cards.map((c) => c.ref)), began = dayOf(e.createdAt);
  const t: Table = { sides: [[], []], days: [], fresh: [], older: [], out: [], gone: Object.keys(e.cards).filter((r) => e.cards[r] != null && !here.has(r)), have: [0, 0], ready: false };
  const rows = new Map<string, DayRow>();
  for (const c of cards) {
    const side = e.cards[c.ref];
    if (side === null) t.out.push(c);
    else if (side === undefined) (c.day ? c.day >= began : c.saved >= Date.parse(e.createdAt)) ? t.fresh.push(c) : t.older.push(c);
    else {
      t.sides[side].push(c);
      if (e.design === "pairs" && c.day) {
        const row = rows.get(c.day) ?? { day: c.day, cards: [null, null] };
        row.cards[side] ??= c;
        rows.set(c.day, row);
      }
    }
  }
  t.days = Array.from(rows.values()).sort((a, b) => a.day.localeCompare(b.day));
  if (e.design === "pairs") { const n = whole(t).length; t.have = [n, n]; }
  else t.have = [t.sides[0].length, t.sides[1].length];
  t.ready = t.have[0] >= e.each && t.have[1] >= e.each;
  return t;
}
/** The days with both halves. */
export const whole = (t: Pick<Table, "days">) => t.days.filter((d): d is { day: string; cards: [Card, Card] } => !!d.cards[0] && !!d.cards[1]);

/** Why a card can't go there, or null when it can. */
export function blocked(e: Experiment, t: Table, c: Card, side: Side): "full" | "taken" | "undated" | null {
  if (e.design === "groups") return t.sides[side].length >= e.each ? "full" : null;
  if (!c.day) return "undated";
  if (t.days.find((d) => d.day === c.day)?.cards[side]) return "taken";
  return t.have[0] >= e.each ? "full" : null;
}

// ── the answer ───────────────────────────────────────────────────

export interface Answer extends Gap {
  verdict: "higher" | "lower" | null;
  /** The two sides' values, day by day for pairs. */
  values: [number[], number[]];
  cards: [Card[], Card[]];
  /** How spread out the readings are: one side's typical distance from its own mean (of the daily differences, for pairs). */
  spread: number;
}
export function answerOf(e: Pick<Experiment, "design" | "each">, t: Pick<Table, "sides" | "days" | "ready">): Answer | null {
  if (!t.ready) return null;
  const cards: [Card[], Card[]] = e.design === "pairs" ? [whole(t).map((d) => d.cards[0]), whole(t).map((d) => d.cards[1])] : t.sides;
  const values: [number[], number[]] = [cards[0].map((c) => c.value), cards[1].map((c) => c.value)];
  const g = (e.design === "pairs" ? pairs : groups)(values[0], values[1]);
  if (!g) return null;
  const spread = e.design === "pairs" ? Math.sqrt(variance(values[0].map((v, i) => v - values[1][i]))) : Math.sqrt((variance(values[0]) + variance(values[1])) / 2);
  return { ...g, verdict: called(g), values, cards, spread };
}

/** How many readings each way would find a true difference of `size` four times in five, given how spread out they are. */
export function eachFor(size: number, spread: number, design: Experiment["design"]): number | null {
  if (!(size > 0)) return null;
  for (let n = 3; n <= 60; n++) {
    const df = design === "pairs" ? n - 1 : 2 * n - 2;
    if ((tAt(0.975, df) + tAt(0.8, df)) * spread * Math.sqrt((design === "pairs" ? 1 : 2) / n) <= size) return n;
  }
  return null;
}

// ── its words ────────────────────────────────────────────────────

const UNIT = { hr: "beats a minute", qtc: "ms" } as const;
/** Whole numbers, except next to zero, where rounding would hide which side of it the number is on. */
export const amount = (v: number) => (Math.abs(v) < 1 ? Math.abs(v).toFixed(1) : String(Math.round(Math.abs(v))));
export const unitOf = (m: Experiment["measure"]) => UNIT[m];

export interface Said { head: string; by: string; range: string }
export function wordsOf(e: Pick<Experiment, "measure" | "sides">, a: Answer, whose: string): Said {
  const [x, y] = e.sides, hr = e.measure === "hr", u = UNIT[e.measure];
  const more = hr ? "faster" : "longer", less = hr ? "slower" : "shorter";
  const way = a.gap >= 0 ? more : less;
  const by = `${amount(a.gap)} ${u}`;
  if (a.verdict) {
    const [lo, hi] = a.verdict === "higher" ? [a.lo, a.hi] : [a.hi, a.lo];
    return {
      head: hr ? `${whose} heart beats ${way} ${x} than ${y}.` : `${whose} QTc is ${way} ${x} than ${y}.`,
      by: `By ${by}, on average.`,
      range: `With 95% confidence, the true difference is between ${amount(lo)} and ${amount(hi)}.`,
    };
  }
  return {
    head: "These readings can’t tell them apart.",
    by: `On average it was ${by} ${way} ${x}, but the readings on each side are too spread out to trust that.`,
    range: `The true difference could be anything from ${amount(a.lo)} ${less} to ${amount(a.hi)} ${more}. That isn’t the same as no difference.`,
  };
}

/** The question itself is about the time of day ("in the evening" against "in the morning"): the hour is no surprise then. */
const HOUR = /\b(in the|at|around|by|before) (the )?(early |late |small )?(morning|evening|afternoon|night|noon|midday|midnight|bedtime|dawn|hours)\b|\bo['’]?clock\b|\b\d{1,2} ?(am|pm)\b/i;

/** What in these very readings could have made the difference instead, or hidden one: only what is true of them. */
export interface Doubt { id: string; text: string; /** the readings it is about, to open */ cards?: Card[] }
export function doubts(e: Experiment, a: Answer): Doubt[] {
  const out: Doubt[] = [], [x, y] = e.sides, [A, B] = a.cards, hours = HOUR.test(x) && HOUR.test(y);
  const why = a.verdict ? "could be the reason" : "could be hiding a difference, or making one";
  const look = [...A, ...B].filter((c) => c.look);
  if (look.length) out.push({ id: "look", cards: look, text: `${look.length === 1 ? "On one of these the rhythm" : `On ${look.length} of these the rhythm`} looked like atrial fibrillation. That matters more than this experiment: open ${look.length === 1 ? "it" : "them"}, and show a doctor.` });
  const clocks = [A, B].map((s) => s.flatMap((c) => (c.clock == null ? [] : [c.clock])));
  if (!hours && clocks.every((c) => c.length >= 3)) {
    const [p, q] = clocks.map(middle), apart = Math.min(Math.abs(p - q), 1440 - Math.abs(p - q));
    if (apart >= 180) out.push({ id: "clock", text: `On average, the readings ${x} were made at ${time(p)} and the ones ${y} at ${time(q)}. A heart’s rate changes over the day by itself, so the hour ${why}.` });
  }
  const at = [A, B].map((s) => s.flatMap((c) => (c.at == null ? [] : [c.at])));
  if (e.design === "groups" && at[0].length === A.length && at[1].length === B.length && (Math.max(...at[0]) < Math.min(...at[1]) || Math.max(...at[1]) < Math.min(...at[0]))) {
    out.push({ id: "order", text: `Every reading on one side was made before the first one on the other. Anything else that changed in between ${why}. Next time, mix the days.` });
  }
  if (!hours && e.design === "pairs" && A.length > 0 && A.every((c, i) => c.clock != null && B[i].clock != null)) {
    const later = A.filter((c, i) => c.clock! > B[i].clock!).length;
    if (later === A.length || later === 0) out.push({ id: "second", text: `The reading ${later ? x : y} always came second. Try a few days of two readings with nothing in between, to see what the wait does by itself.` });
  }
  if (e.measure === "qtc") {
    const hr = [A, B].map((s) => s.flatMap((c) => (c.hr == null ? [] : [c.hr])));
    if (hr.every((h) => h.length >= 3) && Math.abs(avg(hr[0]) - avg(hr[1])) >= 10) {
      out.push({ id: "rate", text: `The heart was also ${Math.round(Math.abs(avg(hr[0]) - avg(hr[1])))} beats a minute ${avg(hr[0]) > avg(hr[1]) ? "faster" : "slower"} ${x}. QTc is corrected for heart rate, but no formula corrects it perfectly.` });
    }
  }
  if (e.measure === "hr" && A.length && B.length && new Set(A.map((c) => c.kind)).size === 1 && new Set(B.map((c) => c.kind)).size === 1 && A[0].kind !== B[0].kind) {
    out.push({ id: "tool", text: "One side came from a watch and the other from 12-lead ECGs. Different recorders, different moments: record both sides the same way next time." });
  }
  const began = dayOf(e.createdAt), before = [...A, ...B].filter((c) => (c.day ? c.day < began : c.saved < Date.parse(e.createdAt))).length;
  if (before) out.push({ id: "before", text: `${before === 1 ? "One of these readings was" : `${before} of these readings were`} made before the question was asked. New ones, made for the question, are the fairer test.` });
  if (e.touched) out.push({ id: "touched", text: "The sorting was changed after the numbers had been seen, so take this answer lightly." });
  return out;
}

const avg = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
const time = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;
/** The middle of some clock times, round the clock: 23:30 and 00:30 meet at midnight. To the quarter hour. */
function middle(minutes: number[]): number {
  const a = minutes.map((m) => (m / 1440) * 2 * Math.PI);
  const m = (Math.atan2(avg(a.map(Math.sin)), avg(a.map(Math.cos))) / (2 * Math.PI)) * 1440;
  return (Math.round((m + 1440) / 15) * 15) % 1440;
}

// ── asking the question ──────────────────────────────────────────

/** Words that make it a test of a medicine: nobody should start, stop, skip or change one to see what happens. */
const MEDICINE = /\b(medicines?|medications?|meds|tablets?|pills?|dose|doses|drugs?|dawai|dawa|goli|insulin|digoxin|warfarin|aspirin|amiodarone|flecainide|thyroxine|inhalers?|antidepressants?|beta[- ]?blockers?|\w{3,}(?:olol|pril|sartan|statin|dipine|azole|mycin|oxacin|triptan))\b/i;
export const aboutMedicine = (text: string) => MEDICINE.test(text);

export const tidySide = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, MAX_SIDE);

/** An experiment out of a file: its shape checked, everything else dropped. */
export function readExperiment(x: unknown): Omit<Experiment, "id" | "profileId"> | null {
  if (!x || typeof x !== "object") return null;
  const e = x as Partial<Experiment>;
  if ((e.measure !== "hr" && e.measure !== "qtc") || (e.design !== "pairs" && e.design !== "groups") || !(EACH as readonly number[]).includes(e.each as number)) return null;
  if (!Array.isArray(e.sides) || e.sides.length !== 2 || !e.sides.every((s) => typeof s === "string" && tidySide(s))) return null;
  if (!e.cards || typeof e.cards !== "object" || typeof e.createdAt !== "string" || Number.isNaN(Date.parse(e.createdAt))) return null;
  const cards: Experiment["cards"] = {};
  for (const [ref, side] of Object.entries(e.cards)) if (/^[rs]:.+/.test(ref) && (side === 0 || side === 1 || side === null)) cards[ref] = side;
  const opened = typeof e.openedAt === "string" && !Number.isNaN(Date.parse(e.openedAt)) ? e.openedAt : null;
  return { measure: e.measure, sides: [tidySide(e.sides[0]), tidySide(e.sides[1])], each: e.each as number, design: e.design, createdAt: e.createdAt, cards, openedAt: opened, ...(e.touched ? { touched: true as const } : {}) };
}
