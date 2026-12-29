/**
 * The living heart's activation sequence: which part of a schematic heart is electrically active at each moment of
 * one beat, timed by the measured P, PR, QRS and QT and shaped by the likely conduction findings.
 * Times are ms from R, like the median beat.
 */
import type { Statement } from "@/lib/cardiosense/types";
import type { BeatTimings } from "./signal";

/** `lbb` is the left bundle's trunk; `laf` and `lpf` its anterior and posterior fascicles. */
export const REGIONS = ["sa", "ra", "la", "av", "his", "rbb", "lbb", "laf", "lpf", "septum", "rv", "lv", "acc"] as const;
export type Region = (typeof REGIONS)[number];

/** Animation variants, from likely findings. Order is display priority. */
export const VARIANTS = ["afib", "aflt", "avb3", "avb2", "wpw", "crbbb", "clbbb", "lafb", "lpfb", "ivcd", "paced", "avb1", "pvc"] as const;
export type Variant = (typeof VARIANTS)[number];

export const VARIANT_OF: Record<string, Variant> = {
  AFIB: "afib",
  AFLT: "aflt",
  WPW: "wpw",
  CRBBB: "crbbb",
  IRBBB: "crbbb",
  CLBBB: "clbbb",
  ILBBB: "clbbb",
  PACE: "paced",
  "1AVB": "avb1",
  "2AVB": "avb2",
  "3AVB": "avb3",
  LAFB: "lafb",
  LPFB: "lpfb",
  IVCD: "ivcd",
  PVC: "pvc",
};

/** The likely findings that change the animation. Incomplete blocks borrow the complete one's pattern. */
export function variantsFrom(statements: Statement[] | null | undefined): { variants: Variant[]; codes: string[]; names: Record<string, string> } {
  const codes: string[] = [];
  const names: Record<string, string> = {};
  const set = new Set<Variant>();
  for (const s of statements ?? []) {
    const v = VARIANT_OF[s.code];
    if (v && s.call === "likely") { set.add(v); codes.push(s.code); if (s.name) names[s.code] = s.name; }
  }
  // one rhythm story at a time: fibrillation wins over flutter; a paced heart has no native bundle block to show
  if (set.has("afib")) set.delete("aflt");
  if (set.has("paced")) for (const v of ["crbbb", "clbbb", "lafb", "lpfb", "ivcd"] as const) set.delete(v);
  if (set.has("crbbb") && set.has("clbbb")) set.delete("crbbb");
  // a blocked left trunk already stops both fascicles; IVCD means no bundle branch pattern; one fascicle story at a time
  if (set.has("clbbb")) { set.delete("lafb"); set.delete("lpfb"); }
  if (set.has("crbbb") || set.has("clbbb")) set.delete("ivcd");
  if (set.has("lafb")) set.delete("lpfb");
  // complete block: no impulse gets through, so a long PR has nothing to say
  if (set.has("avb3")) { set.delete("avb1"); set.delete("avb2"); }
  return { variants: VARIANTS.filter((v) => set.has(v)), codes, names };
}

/** One region's activation: it lights from `on` (start) to `full`, stays active, recovers from `rec` to `recEnd`. */
export interface Span { on: number; full: number; rec: number; recEnd: number; blocked?: boolean }

export interface HeartPlan {
  start: number;
  end: number;
  spans: Partial<Record<Region, Span>>;
  /** Atria flicker (fibrillation) or circulate (flutter) the whole beat instead of one P wave. */
  atria: "sinus" | "fibrillation" | "flutter";
  variants: Variant[];
  /** The signal reached the node and went no further: no beat. */
  stopped?: true;
  /** The wave's path through the conduction system, for the travelling dot: [time, point id]. */
  path: [number, PathPoint][];
}

export type PathPoint = "sa" | "av" | "his" | "rbbEnd" | "lbbEnd" | "lafEnd" | "apex" | "rvFocus" | "lvBase";

export type Scene = "usual" | "early" | "stopped";

/**
 * Build the plan for one beat. The usual beat follows the measured timings; the "early" scene (a premature
 * ventricular beat) starts in the ventricle, skips the atria and the bundles, and spreads slowly through muscle. The
 * "stopped" one (second-degree block) lights the atria as usual, reaches the node, and dies out there.
 */
export function heartPlan(t: BeatTimings, variants: Variant[], window: { start: number; end: number }, scene: Scene = "usual"): HeartPlan {
  const has = (v: Variant) => variants.includes(v);
  const qOn = t.qrsOn;
  const Q = t.qrsMs;
  const repolOn = t.tOn;
  const repolEnd = t.tOff;
  const spans: Partial<Record<Region, Span>> = {};
  const vent = (on: number, full: number): Span => ({ on, full, rec: repolOn, recEnd: repolEnd });

  if (scene === "early") {
    const w = Q * 1.6;
    spans.lv = vent(qOn, qOn + 0.55 * w);
    spans.septum = vent(qOn + 0.3 * w, qOn + 0.7 * w);
    spans.rv = vent(qOn + 0.45 * w, qOn + w);
    spans.rbb = { ...vent(qOn, qOn), blocked: true };
    spans.lbb = { ...vent(qOn, qOn), blocked: true };
    return {
      start: window.start, end: window.end, spans, atria: "sinus", variants,
      path: [[qOn, "lvBase"], [qOn + 0.5 * w, "apex"], [qOn + w, "rvFocus"]],
    };
  }

  if (scene === "stopped" && t.pOn !== null && t.pOff !== null) {
    const pd = t.pOff - t.pOn;
    spans.sa = { on: t.pOn, full: t.pOn + 8, rec: t.pOn + 20, recEnd: t.pOn + 50 };
    spans.ra = { on: t.pOn, full: t.pOn + 0.65 * pd, rec: qOn, recEnd: qOn + Q };
    spans.la = { on: t.pOn + 0.3 * pd, full: t.pOff, rec: qOn, recEnd: qOn + Q };
    spans.av = { on: t.pOn + 0.5 * pd, full: t.pOff + 20, rec: qOn - 30, recEnd: qOn + 220 };
    return { start: window.start, end: window.end, spans, atria: "sinus", variants, stopped: true, path: [[t.pOn, "sa"], [t.pOn + 0.5 * pd, "av"], [qOn + 220, "av"]] };
  }

  const atria: HeartPlan["atria"] = has("afib") ? "fibrillation" : has("aflt") ? "flutter" : "sinus";
  const path: [number, PathPoint][] = [];
  const avb3 = has("avb3");
  if (atria === "sinus" && t.pOn !== null && t.pOff !== null) {
    const pd = t.pOff - t.pOn;
    spans.sa = { on: t.pOn, full: t.pOn + 8, rec: t.pOn + 20, recEnd: t.pOn + 50 };
    spans.ra = { on: t.pOn, full: t.pOn + 0.65 * pd, rec: qOn, recEnd: qOn + Q };
    spans.la = { on: t.pOn + 0.3 * pd, full: t.pOff, rec: qOn, recEnd: qOn + Q };
    spans.av = { on: t.pOn + 0.5 * pd, full: qOn - 10, rec: qOn + 20, recEnd: qOn + 60, blocked: avb3 };
    if (!avb3) path.push([t.pOn, "sa"], [t.pOn + 0.5 * pd, "av"]);
  } else {
    // no single P: the node passes an impulse shortly before the QRS
    spans.av = { on: qOn - 60, full: qOn - 10, rec: qOn + 20, recEnd: qOn + 60, blocked: avb3 };
    if (!avb3) path.push([qOn - 60, "av"]);
  }
  // complete block: nothing crosses the node; the beat starts from an escape focus below it, on its own
  if (avb3) path.push([qOn - 15, "his"]);
  else path.push([qOn - 10, "av"], [qOn, "his"]);

  spans.his = { on: qOn - 15, full: qOn, rec: qOn + 30, recEnd: qOn + 80 };
  const bundle = (blocked = false): Span => ({ on: qOn, full: qOn + 0.25 * Q, rec: qOn + 40, recEnd: qOn + 90, blocked });
  const fascicles = (laf: boolean, lpf: boolean) => { spans.laf = bundle(laf); spans.lpf = bundle(lpf); };

  if (has("paced")) {
    // a lead in the right ventricle's tip starts the beat: right side first, left side late, no bundles used
    spans.rv = vent(qOn, qOn + 0.55 * Q);
    spans.septum = vent(qOn + 0.2 * Q, qOn + 0.6 * Q);
    spans.lv = vent(qOn + 0.4 * Q, qOn + Q);
    path.splice(0, path.length, [qOn, "apex"], [qOn + 0.5 * Q, "rvFocus"], [qOn + Q, "lbbEnd"]);
  } else if (has("crbbb")) {
    spans.lbb = bundle();
    spans.rbb = bundle(true);
    spans.septum = vent(qOn, qOn + 0.35 * Q);
    spans.lv = vent(qOn + 0.1 * Q, qOn + 0.6 * Q);
    spans.rv = vent(qOn + 0.45 * Q, qOn + Q);
    path.push([qOn + 0.25 * Q, "lbbEnd"], [qOn + 0.6 * Q, "apex"], [qOn + Q, "rvFocus"]);
  } else if (has("clbbb")) {
    spans.rbb = bundle();
    spans.lbb = bundle(true);
    fascicles(true, true);
    spans.septum = vent(qOn, qOn + 0.4 * Q);
    spans.rv = vent(qOn + 0.1 * Q, qOn + 0.55 * Q);
    spans.lv = vent(qOn + 0.4 * Q, qOn + Q);
    path.push([qOn + 0.25 * Q, "rbbEnd"], [qOn + 0.55 * Q, "apex"], [qOn + Q, "lbbEnd"]);
  } else if (has("lafb")) {
    // the front-upper fascicle is silent: the left ventricle is reached from below, its upper wall last (left axis)
    spans.rbb = bundle(); spans.lbb = bundle(); fascicles(true, false);
    spans.septum = vent(qOn, qOn + 0.3 * Q);
    spans.rv = vent(qOn + 0.15 * Q, qOn + 0.75 * Q);
    spans.lv = vent(qOn + 0.15 * Q, qOn + 0.95 * Q);
    path.push([qOn + 0.25 * Q, "lbbEnd"], [qOn + 0.5 * Q, "apex"], [qOn + 0.95 * Q, "lvBase"]);
  } else if (has("lpfb")) {
    // the back-lower fascicle is silent: the left ventricle is reached from above, its lower wall last (right axis)
    spans.rbb = bundle(); spans.lbb = bundle(); fascicles(false, true);
    spans.septum = vent(qOn, qOn + 0.3 * Q);
    spans.rv = vent(qOn + 0.15 * Q, qOn + 0.75 * Q);
    spans.lv = vent(qOn + 0.15 * Q, qOn + 0.95 * Q);
    path.push([qOn + 0.25 * Q, "lafEnd"], [qOn + 0.45 * Q, "lvBase"], [qOn + 0.95 * Q, "apex"]);
  } else if (has("ivcd")) {
    // every branch conducts, but the wave creeps through the muscle: everything lights up slowly
    spans.rbb = { ...bundle(), full: qOn + 0.4 * Q }; spans.lbb = { ...bundle(), full: qOn + 0.4 * Q };
    spans.laf = spans.lbb; spans.lpf = spans.lbb;
    spans.septum = vent(qOn, qOn + 0.5 * Q);
    spans.rv = vent(qOn + 0.2 * Q, qOn + 0.95 * Q);
    spans.lv = vent(qOn + 0.2 * Q, qOn + Q);
    path.push([qOn + 0.4 * Q, "lbbEnd"], [qOn + 0.85 * Q, "apex"]);
  } else {
    spans.rbb = bundle();
    spans.lbb = bundle();
    spans.septum = vent(qOn, qOn + 0.3 * Q);
    spans.lv = vent(qOn + 0.15 * Q, qOn + 0.85 * Q);
    spans.rv = vent(qOn + 0.15 * Q, qOn + 0.75 * Q);
    path.push([qOn + 0.25 * Q, "lbbEnd"], [qOn + 0.6 * Q, "apex"]);
  }
  // the fascicles follow the trunk unless a variant set them
  if (!spans.laf && spans.lbb) spans.laf = spans.lbb;
  if (!spans.lpf && spans.lbb) spans.lpf = spans.lbb;

  if (has("wpw")) {
    // an extra bridge lets part of the left ventricle start before the normal route arrives (the delta wave)
    const from = t.pOff ?? qOn - 40;
    spans.acc = { on: from - 10, full: qOn, rec: qOn + 30, recEnd: qOn + 80 };
    const lv = spans.lv as Span;
    spans.lv = { ...lv, on: qOn, full: Math.max(lv.full, qOn + 0.7 * Q) };
  }

  path.sort((a, b) => a[0] - b[0]);
  return { start: window.start, end: window.end, spans, atria, variants, path };
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Activation level 0-1 of a region at time `ms` (1 = fully active, back to 0 after recovery). */
export function levelAt(s: Span | undefined, ms: number): number {
  if (!s || s.blocked) return 0;
  if (ms < s.on) return 0;
  const up = s.full > s.on ? ease((ms - s.on) / (s.full - s.on)) : 1;
  if (ms < s.rec) return up;
  return up * (1 - (s.recEnd > s.rec ? ease((ms - s.rec) / (s.recEnd - s.rec)) : 1));
}

/** Deterministic flicker for fibrillating (fast, uneven) or fluttering (fast, regular) atria. */
export function atrialFlicker(kind: "fibrillation" | "flutter", ms: number, part: 0 | 1): number {
  if (kind === "flutter") {
    const phase = ((ms / 200) + part * 0.5) % 1; // about 300 per minute, the two atria half a cycle apart
    return 0.25 + 0.5 * Math.max(0, Math.sin(phase * Math.PI * 2));
  }
  const s = Math.sin(ms * 0.047 + part * 1.7) + Math.sin(ms * 0.031 + part * 4.1) + Math.sin(ms * 0.083 + part * 0.6);
  return 0.2 + 0.5 * Math.abs(s / 3);
}

/** Every region's level at one moment. */
export function heartStateAt(plan: HeartPlan, ms: number): Record<Region, number> {
  const out = {} as Record<Region, number>;
  for (const r of REGIONS) out[r] = levelAt(plan.spans[r], ms);
  if (plan.atria !== "sinus") {
    out.ra = atrialFlicker(plan.atria, ms, 0);
    out.la = atrialFlicker(plan.atria, ms, 1);
    out.sa = 0;
  }
  return out;
}

/** Where the travelling dot is: between which two path points, and how far. Null before or after the journey. */
export function dotAt(plan: HeartPlan, ms: number): { from: PathPoint; to: PathPoint; f: number } | null {
  const p = plan.path;
  if (!p.length || ms < p[0][0] || ms > p[p.length - 1][0]) return null;
  for (let i = 1; i < p.length; i++) {
    if (ms <= p[i][0]) {
      const span = p[i][0] - p[i - 1][0];
      return { from: p[i - 1][1], to: p[i][1], f: span > 0 ? (ms - p[i - 1][0]) / span : 1 };
    }
  }
  return { from: p[p.length - 1][1], to: p[p.length - 1][1], f: 1 };
}

export type Phase = "rest" | "atria" | "pause" | "ventricles" | "hold" | "recover";

export function phaseAt(t: BeatTimings, ms: number, atria: HeartPlan["atria"] = "sinus"): Phase {
  if (atria === "sinus" && t.pOn !== null && t.pOff !== null) {
    if (ms >= t.pOn && ms < t.pOff) return "atria";
    if (ms >= t.pOff && ms < t.qrsOn) return "pause";
  }
  if (ms >= t.qrsOn && ms < t.qrsOff) return "ventricles";
  if (ms >= t.qrsOff && ms < t.tOn) return "hold";
  if (ms >= t.tOn && ms < t.tOff) return "recover";
  return "rest";
}

/** The still frames for reduced motion: one moment in the middle of each phase that this beat has. */
export function stillFrames(t: BeatTimings, atria: HeartPlan["atria"]): { phase: Phase; ms: number }[] {
  const out: { phase: Phase; ms: number }[] = [];
  if (atria === "sinus" && t.pOn !== null && t.pOff !== null) {
    out.push({ phase: "atria", ms: (t.pOn + t.pOff) / 2 });
    out.push({ phase: "pause", ms: (t.pOff + t.qrsOn) / 2 });
  } else {
    out.push({ phase: "rest", ms: t.qrsOn - 80 });
  }
  out.push({ phase: "ventricles", ms: t.qrsOn + 0.3 * t.qrsMs });
  out.push({ phase: "ventricles", ms: t.qrsOn + 0.8 * t.qrsMs });
  out.push({ phase: "recover", ms: (t.tOn + t.tOff) / 2 });
  return out;
}
