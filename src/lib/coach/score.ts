/**
 * Turns the checks (and, when it is there, the learned model) into what the person sees: one hint about the worst
 * problem, how full the quality ring is, and when the photo takes itself.
 */
import { glareLeads, OK_SCORE, type CheckName, type Reading } from "./checks";
import { CLASSES, LEADS, leadsOf, nameLeads, type CoachLayout, type Lead } from "./layouts";
import { insideQuad, type Quad } from "./image";

// ── the model's answer ───────────────────────────────────────────

/** What ships beside the model file (public/models/coach/bundle.json, written by the training job). */
export interface CoachBundle {
  name: string;
  model: { file: string; sha256: string; bytes: number; int8: boolean };
  inputs: ("frame" | "detail")[];
  layouts: CoachLayout[];
  turns: number[];
  /** Predicted page SNR (dB) at which a picture is worth taking. */
  threshold_db: number;
  usable_db: number;
  /** Passed its pre-registered tests? If not, the score decides nothing and is not shown. */
  score_ships: boolean;
  layout_ships: boolean;
}

export interface ModelReading {
  at: number;
  layout: CoachLayout;
  /** Probability of that layout. */
  sure: number;
  turn: 0 | 90 | 180 | 270;
  turnSure: number;
  /** The 12-lead block: the page's own top left, top right, bottom right, bottom left, in fractions of the picture. */
  block: Quad;
  /** Expected digitisation SNR per lead, dB; null when the score did not pass its tests. */
  leadDb: Partial<Record<Lead, number>> | null;
  pageDb: number | null;
  ms: number;
}

export const SNR_MIN = -5, SNR_MAX = 25;

const softmax = (v: ArrayLike<number>) => {
  const m = Math.max(...Array.from(v)), e = Array.from(v, (x) => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
};
const top = (p: number[]) => p.reduce((b, x, i) => (x > p[b] ? i : b), 0);

/** Raw outputs -> reading; the page score is the training code's net.page_score. */
export function readOutputs(o: { layout: ArrayLike<number>; turn: ArrayLike<number>; quad: ArrayLike<number>; snr: ArrayLike<number> }, b: CoachBundle): Omit<ModelReading, "at" | "ms" | "block"> & { quad: [number, number][] } {
  const pl = softmax(o.layout), pt = softmax(o.turn), k = top(pl), t = top(pt);
  const layout = (b.layouts ?? CLASSES)[k];
  const leads = leadsOf(layout);
  const page = leads.length ? leads.reduce((s, l) => s + o.snr[LEADS.indexOf(l)], 0) / leads.length : SNR_MIN;
  const clip = (v: number) => Math.max(SNR_MIN, Math.min(SNR_MAX, v));
  return {
    layout, sure: pl[k], turn: (b.turns?.[t] ?? 0) as ModelReading["turn"], turnSure: pt[t],
    quad: [0, 1, 2, 3].map((i) => [o.quad[2 * i], o.quad[2 * i + 1]]),
    leadDb: b.score_ships ? Object.fromEntries(leads.map((l) => [l, clip(o.snr[LEADS.indexOf(l)])])) : null,
    pageDb: b.score_ships ? clip(page) : null,
  };
}

/** The model's layout is used only when it passed its tests, is sure, and agrees with a page being there. */
export const LAYOUT_SURE = 0.7;
export function trustedLayout(m: ModelReading | null, b: CoachBundle | null): CoachLayout | null {
  return m && b?.layout_ships && m.layout !== "none" && m.sure >= LAYOUT_SURE ? m.layout : null;
}

// ── hints ────────────────────────────────────────────────────────

export type HintCode = "find" | "notEcg" | "whole" | "upright" | "near" | "level" | "steady" | "dark" | "shadow" | "glare" | "sharp" | "hold";
export interface Hint { code: HintCode; text: string }

/** Which complaint wins when two are equally bad: fix the framing before the light, the light before the focus. */
const ORDER: CheckName[] = ["page", "whole", "upright", "near", "light", "glare", "steady", "level", "sharp", "shadow"];

const COMPASS: [string, (x: number, y: number) => boolean][] = [
  ["left", (x) => x < 0.34], ["right", (x) => x > 0.66], ["top", (_x, y) => y < 0.34], ["bottom", (_x, y) => y > 0.66],
];
function whereGlare(r: Reading): string {
  const l = r.light;
  if (!l) return "";
  let x = 0, y = 0, n = 0;
  l.tiles.forEach((v, k) => { if (v) { x += ((k % 24) + 0.5) / 24; y += (Math.floor(k / 24) + 0.5) / 18; n++; } });
  if (!n) return "";
  const at = COMPASS.filter(([, f]) => f(x / n, y / n)).map(([w]) => w);
  return at.length ? ` on the ${at.length === 2 ? `${at[1]} ${at[0]}` : at[0]}` : " in the middle";
}

export function hintFor(code: HintCode, r: Reading | null, leads: Lead[] = []): string {
  switch (code) {
    case "find": return "Point the camera at the whole ECG page";
    case "notEcg": return "This doesn't look like an ECG page: find the sheet with the red or pink grid";
    case "whole": return (r?.page?.cut.filter(Boolean).length ?? 0) >= 3 ? "Move back: the edges of the page are cut off" : `Move ${cutSide(r)}: part of the page is cut off`;
    case "upright": return "The page is sideways: turn it, or your phone, so the writing is upright";
    case "near": return "Move closer, so the page fills the picture";
    case "level": return (Math.abs(r?.grid?.angle ?? 0) > 8) ? "Straighten the page in the picture" : "Hold the phone flat above the page";
    case "steady": return "Hold still";
    case "dark": return "Too dark: turn on a light or move to a window";
    case "shadow": return "There's a shadow across the page: move so you're not blocking the light";
    case "glare": return leads.length ? `Glare over ${nameLeads(leads)}: tilt the phone a little` : `Glare${r ? whereGlare(r) : ""}: tilt the phone a little`;
    case "sharp": return "Blurry: hold still, or move back a little until it is sharp";
    case "hold": return "That's good: hold still";
  }
}

function cutSide(r: Reading | null): string {
  const c = r?.page?.cut;
  if (!c) return "back";
  const gone = (["up", "right", "down", "left"] as const).filter((_, i) => c[i]);
  return gone.length === 1 ? gone[0] : "back";
}

// ── the verdict on one frame ─────────────────────────────────────

export interface Verdict {
  /** 0 to 1: how full the ring is. 1 exactly when the frame may be taken. */
  quality: number;
  ready: boolean;
  worst: HintCode;
  hint: Hint;
  /** Leads the hint is about. */
  leads: Lead[];
  layout: CoachLayout | null;
  /** The learned score's view of this frame: true when pictures like it tend to read poorly, null when it has none. */
  tends: boolean | null;
}

/**
 * What the learned score may say, and how. Its pre-registered test (backend ml/results/coach, 24 Dec) passed pooled
 * over kinds of picture but failed within most kinds: it knows which KINDS of picture read badly, not which photo of a
 * kind is the bad one. So it never holds a capture back, never names a lead, never shows a number, and speaks only
 * about pictures like this one, once it has held that view for a while (Flow.tends).
 */
export const TENDS_TEXT = "Pictures like this one often read less well. Smoothing the paper flat and evening out the light can help, and you can still take it.";
export const TENDS_SHOW = 0.6;

const CODE: Record<CheckName, HintCode> = { page: "find", whole: "whole", upright: "upright", near: "near", level: "level", steady: "steady", light: "dark", shadow: "shadow", glare: "glare", sharp: "sharp" };

/** A model reading older than this says nothing about the frame in view. */
export const MODEL_STALE_MS = 900;

export function judge(r: Reading, m: ModelReading | null, b: CoachBundle | null): Verdict {
  const fresh = m && Math.abs(r.at - m.at) <= MODEL_STALE_MS ? m : null;
  const layout = trustedLayout(fresh, b);
  const block = fresh && layout ? fresh.block : null;
  const scores = { ...r.checks };
  // the model reads the writing's direction; the sheet's shape alone cannot tell a tall page from a turned one
  if (layout && fresh && fresh.turnSure >= 0.8) {
    const up = fresh.turn === 0;
    scores.upright = { value: fresh.turn, score: up ? 1 : 0.2, ok: up };
  }
  const gridSeen = r.grid !== null;
  let worst: HintCode = "hold", low = 1, name: CheckName | null = null;
  for (const c of ORDER) {
    const s = scores[c];
    if (s.ok) { if (s.score < low) low = s.score; continue; }
    if (name === null || s.score < scores[name].score - 0.1) name = c;
    if (c === "page") break; // without a page the rest means nothing
  }
  let leads: Lead[] = [];
  if (name) {
    worst = CODE[name];
    low = Math.min(low, scores[name].score);
    if (name === "glare" && r.page && r.light && layout && block) leads = glareLeads(r.light, r.page.quad, layout, block);
  } else if (!gridSeen && !layout) {
    worst = "notEcg"; low = 0.15;
  } else if (fresh && b?.layout_ships && fresh.layout === "none" && fresh.sure > 0.8) {
    worst = "notEcg"; low = 0.15;
  }
  const oks = ORDER.filter((c) => scores[c].ok).length / ORDER.length;
  let quality = worst === "hold" ? 1 : 0.9 * (0.6 * oks + 0.4 * (low / OK_SCORE > 1 ? 1 : low / OK_SCORE));
  if (worst === "find") quality = Math.min(quality, 0.08);
  if (worst === "notEcg") quality = 0.15;
  const ready = worst === "hold" && quality >= 1;
  const tends = b?.score_ships && fresh && fresh.pageDb !== null ? fresh.pageDb < b.threshold_db : null;
  return { quality, ready, worst, hint: { code: worst, text: hintFor(worst, r, leads) }, leads, layout, tends };
}

// ── over time ────────────────────────────────────────────────────

/** Good frames must hold this long before the photo takes itself, and one bad frame in between is forgiven. */
export const HOLD_MS = 700;
const FORGIVE_MS = 180;
/** A hint stays at least this long, so that words do not flicker. */
export const HINT_MS = 900;

export interface Flow { hint: Hint; hintSince: number; pending: { code: HintCode; since: number } | null; goodSince: number | null; lastGood: number | null; quality: number; capture: boolean; frames: number;
  /** 0 to 1: how steadily the learned score has said pictures like this read poorly; shown from TENDS_SHOW. */
  tends: number }

export const startFlow = (): Flow => ({ hint: { code: "find", text: hintFor("find", null) }, hintSince: -1e9, pending: null, goodSince: null, lastGood: null, quality: 0, capture: false, frames: 0, tends: 0 });

export function step(f: Flow, v: Verdict, at: number): Flow {
  let { goodSince, lastGood } = f;
  if (v.ready) { goodSince ??= at; lastGood = at; } else if (lastGood === null || at - lastGood > FORGIVE_MS) { goodSince = null; lastGood = null; }
  const frames = v.ready ? f.frames + 1 : goodSince === null ? 0 : f.frames;
  // at least three good frames: on a slow phone two checks could span the hold by themselves
  const capture = v.ready && goodSince !== null && at - goodSince >= HOLD_MS && frames >= 3;
  let { hint, hintSince, pending } = f;
  if (v.worst === hint.code) { hint = v.hint; pending = null; } else {
    pending = pending?.code === v.worst ? pending : { code: v.worst, since: at };
    const settled = at - pending.since >= 150, shown = at - hintSince >= HINT_MS;
    if ((settled && shown) || v.worst === "hold" || hintSince < 0) { hint = v.hint; hintSince = at; pending = null; }
  }
  // the ring eases towards the frame's quality instead of jumping
  const quality = v.ready ? Math.min(1, Math.max(f.quality, 0.6) + 0.15) : f.quality + (v.quality - f.quality) * 0.35;
  // a slow average, so that one frame's opinion never shows; frames without an opinion leave it as it was
  const tends = v.tends === null ? f.tends : f.tends + ((v.tends ? 1 : 0) - f.tends) * 0.12;
  return { hint, hintSince, pending, goodSince, lastGood, quality, capture, frames, tends };
}

/** Leads whose cell holds a point (for tapping the overlay). */
export const leadAt = (cells: { lead: Lead; quad: Quad }[], x: number, y: number): Lead | null => cells.find((c) => insideQuad(c.quad, x, y))?.lead ?? null;
